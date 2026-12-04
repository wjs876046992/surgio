import type { ArtifactConfig } from '../types.js'

export type RenderContext = Readonly<Record<string, unknown>>

export interface Renderer {
  /**
   * 模板内容指纹，参与渲染缓存 key。
   *
   * 只由模板名（`artifact.template`）参与 key 是不够的：模板内容变了但名字没变时，
   * 旧缓存会被继续命中，表现为「改了模板、重新部署了，配置却还是旧的」。
   * 因此渲染器在创建时把自身模板内容摘要一次，交给缓存 key 使用。
   *
   * 可选：自定义 Renderer 可以不提供（届时退化为只按模板名区分）。
   */
  readonly templateFingerprint?: string
  renderArtifact(artifact: ArtifactConfig, context: RenderContext): string
  renderTemplate(name: string, context?: RenderContext): string
}

interface RendererSource {
  readonly templateFingerprint?: string
  readonly renderTemplate: (name: string, context: RenderContext) => string
  readonly loadJsonTemplate: (name: string) => unknown
  readonly resolveTemplateName?: (artifact: ArtifactConfig) => string
}

const defaultTemplateName = (artifact: ArtifactConfig): string => {
  if (artifact.templateString) {
    throw new Error(`Artifact ${artifact.name} 的内联模板尚未注册`)
  }
  return `${artifact.template}.tpl`
}

export const createRenderer = (source: RendererSource): Renderer => ({
  templateFingerprint: source.templateFingerprint,
  renderArtifact(artifact, context) {
    if (artifact.templateType !== 'json') {
      const name = source.resolveTemplateName
        ? source.resolveTemplateName(artifact)
        : defaultTemplateName(artifact)
      return source.renderTemplate(name, context)
    }

    if (!artifact.extendTemplate) {
      throw new Error('JSON 模板需要提供 extendTemplate 函数')
    }

    const name = `${artifact.template}.json`
    try {
      const template = source.loadJsonTemplate(name)
      if (template === undefined) {
        throw new Error(`JSON 模板 ${name} 不存在`)
      }
      const input = JSON.parse(JSON.stringify(template))
      return JSON.stringify(artifact.extendTemplate(input, context), null, 2)
    } catch (error) {
      const message = error instanceof Error ? `: ${error.message}` : ''
      throw new Error(`Error when rendering JSON template ${name}${message}`, {
        cause: error,
      })
    }
  },

  renderTemplate(name, context = {}) {
    return source.renderTemplate(name, context)
  },
})
