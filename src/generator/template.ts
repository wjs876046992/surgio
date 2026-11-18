import path from 'node:path'
import fs from 'fs-extra'
import nunjucks from 'nunjucks'

import { createRenderer } from '../runtime/renderer.js'
import { computeTemplateFingerprint } from '../runtime/template-fingerprint.js'
import { addProxyToSurgeRuleSet } from '../utils/remote-snippet.js'

import { createTemplateFilters } from './template-filters.js'

import type { Renderer } from '../runtime/renderer.js'
import type { ArtifactConfig, ClashCoreType, RemoteSnippet } from '../types.js'

export {
  convertNewSurgeScriptRuleToQuantumultXRewriteRule,
  convertSurgeScriptRuleToQuantumultXRewriteRule,
} from './template-filters.js'

export interface CreateNodeRendererOptions {
  readonly artifacts?: ReadonlyArray<ArtifactConfig>
  readonly clashCore?: ClashCoreType
}

/**
 * 读取模板目录下所有模板内容，供缓存 key 的指纹使用。
 *
 * JSON 模板也参与：`extendTemplate` 的输出完全由它决定，内容变了同样必须让缓存失效。
 * ⚠️ JSON 一律先 parse 再 stringify，与 Worker 侧（manifest 只存解析后的对象）保持
 *    一致；否则仅因源文件多一个空格，两端的指纹就会分叉。
 *
 * 读取失败（目录不存在、权限问题）时返回 `undefined` 而不是抛错 —— 缓存 key 是
 * 优化项，不该成为渲染前置条件。
 */
function collectTemplateSources(
  templateDir: string,
): Record<string, string> | undefined {
  try {
    const sources: Record<string, string> = {}
    const walk = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const absolute = path.join(directory, entry.name)
        if (entry.isDirectory()) {
          walk(absolute)
        } else if (/\.(?:tpl|json)$/.test(entry.name)) {
          const name = absolute
            .slice(templateDir.length + 1)
            .split(path.sep)
            .join('/')
          sources[name] = entry.name.endsWith('.json')
            ? JSON.stringify(fs.readJsonSync(absolute))
            : fs.readFileSync(absolute, 'utf8')
        }
      }
    }
    walk(templateDir)
    return sources
  } catch {
    return undefined
  }
}

export function createNodeRenderer(
  templateDir: string,
  options: CreateNodeRendererOptions = {},
): Renderer {
  const inlineTemplates = new Map<string, string>()
  for (const artifact of options.artifacts ?? []) {
    if (artifact.templateString) {
      inlineTemplates.set(
        `__artifacts__/${artifact.name}.tpl`,
        artifact.templateString,
      )
    }
  }
  const memoryLoader: nunjucks.ILoader = {
    getSource(name) {
      const source = inlineTemplates.get(name)
      return source === undefined
        ? null!
        : { src: source, path: name, noCache: true }
    },
  }
  const engine = new nunjucks.Environment(
    [memoryLoader, new nunjucks.FileSystemLoader(templateDir)],
    { autoescape: false },
  )
  for (const [name, filter] of Object.entries(createTemplateFilters(options))) {
    engine.addFilter(name, filter)
  }
  const templateFingerprint = computeTemplateFingerprint({
    ...collectTemplateSources(templateDir),
    ...(Object.fromEntries(inlineTemplates) as Record<string, string>),
  })
  return createRenderer({
    templateFingerprint,
    renderTemplate: (name, context) => engine.render(name, context),
    loadJsonTemplate: (name) => fs.readJsonSync(path.join(templateDir, name)),
    resolveTemplateName(artifact) {
      if (!artifact.templateString) return `${artifact.template}.tpl`
      const name = `__artifacts__/${artifact.name}.tpl`
      inlineTemplates.set(name, artifact.templateString)
      return name
    },
  })
}

export const loadLocalSnippet = (
  cwd: string,
  relativeFilePath?: string,
): RemoteSnippet => {
  /* istanbul ignore next -- @preserve */
  if (!relativeFilePath) throw new Error('必须指定一个文件')
  const absFilePath = path.join(cwd, relativeFilePath)
  const file = fs.readFileSync(absFilePath, { encoding: 'utf-8' })
  return {
    url: absFilePath,
    name: '',
    main: (rule: string) => addProxyToSurgeRuleSet(file, rule),
    text: file,
  }
}
