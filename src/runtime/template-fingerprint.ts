import { toMD5 } from '../utils/portable.js'

/**
 * 模板内容指纹，用于让渲染缓存 key 感知「模板内容变了」。
 *
 * 只把模板名（`artifact.template`）编进 key 是不够的：模板内容改了但名字没变时，
 * 旧缓存仍会被命中 —— 表现为「改了模板、重新部署，配置却还是旧的」，只能靠手动
 * flush 才能恢复。
 *
 * 输入按模板名排序后再摘要，保证同样的模板集合在任何平台上算出同一个指纹。
 * 空输入返回 `undefined`，让 key 保持与旧版本一致（也便于调用方跳过）。
 */
export const computeTemplateFingerprint = (
  sources: Readonly<Record<string, string>> | undefined,
): string | undefined => {
  const entries = Object.entries(sources ?? {})
  if (entries.length === 0) return undefined

  const normalized = entries
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([name, source]) => `${name}\u0000${source}`)
    .join('\u0001')

  return toMD5(normalized)
}
