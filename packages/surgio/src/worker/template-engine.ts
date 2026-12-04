import { createTemplateFilters } from '../generator/template-filters.js'
import { createRenderer } from '../runtime/renderer.js'
import { computeTemplateFingerprint } from '../runtime/template-fingerprint.js'

import { PrecompiledTemplateEnvironment } from './precompiled-environment.js'

import type { Renderer } from '../runtime/renderer.js'
import type { ClashCoreType } from '../types.js'
import type { WorkerManifest } from './types.js'

export const createPrecompiledRenderer = (
  manifest: Pick<
    WorkerManifest,
    'artifactTemplates' | 'jsonTemplates' | 'templates' | 'rawTemplates'
  >,
  options: { readonly clashCore?: ClashCoreType } = {},
): Renderer => {
  const engine = new PrecompiledTemplateEnvironment(manifest.templates)
  for (const [name, filter] of Object.entries(createTemplateFilters(options))) {
    engine.addFilter(name, filter)
  }
  // 直接复用构建期留存的模板原文：它既覆盖 .tpl 也覆盖 artifact 的内联模板，
  // 且不必在运行时反查预编译产物。
  // JSON 模板在 manifest 里是解析后的对象，序列化方式必须与 Node 侧一致，
  // 否则仅因源文件空白差异就会让两端指纹分叉。
  const templateFingerprint = computeTemplateFingerprint({
    ...manifest.rawTemplates,
    ...Object.fromEntries(
      Object.entries(manifest.jsonTemplates).map(([name, value]) => [
        name,
        JSON.stringify(value),
      ]),
    ),
  })
  return createRenderer({
    templateFingerprint,
    renderTemplate: (name, context) => engine.render(name, context),
    loadJsonTemplate: (name) => manifest.jsonTemplates[name],
    resolveTemplateName(artifact) {
      if (!artifact.templateString) return `${artifact.template}.tpl`
      const name = manifest.artifactTemplates[artifact.name]
      if (!name) throw new Error(`Artifact ${artifact.name} 的内联模板尚未编译`)
      return name
    },
  })
}
