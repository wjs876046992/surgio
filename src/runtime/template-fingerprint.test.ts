import { expect, test } from 'vitest'

import { computeTemplateFingerprint } from './template-fingerprint.js'

test('相同的模板集合产生相同指纹，与键顺序无关', () => {
  const forward = computeTemplateFingerprint({ 'a.tpl': 'A', 'b.tpl': 'B' })
  const reversed = computeTemplateFingerprint({ 'b.tpl': 'B', 'a.tpl': 'A' })

  expect(forward).toBe(reversed)
  expect(forward).toBeTypeOf('string')
})

test('模板内容变化会改变指纹', () => {
  const before = computeTemplateFingerprint({ 'a.tpl': 'A' })

  expect(computeTemplateFingerprint({ 'a.tpl': 'A2' })).not.toBe(before)
})

test('模板名变化会改变指纹（防止内容相同但引用不同）', () => {
  expect(computeTemplateFingerprint({ 'a.tpl': 'A' })).not.toBe(
    computeTemplateFingerprint({ 'b.tpl': 'A' }),
  )
})

test('拼接分隔符不可被内容伪造，避免边界歧义', () => {
  // name+content 直接拼接时，("ab","c") 与 ("a","bc") 会得到同一个串
  expect(computeTemplateFingerprint({ 'ab.tpl': 'c' })).not.toBe(
    computeTemplateFingerprint({ 'a.tpl': 'bc' }),
  )
  expect(computeTemplateFingerprint({ 'a.tpl': 'x', 'b.tpl': 'y' })).not.toBe(
    computeTemplateFingerprint({ 'a.tpl': 'xy' }),
  )
})

test('空集合返回 undefined，保持旧缓存 key 不变', () => {
  expect(computeTemplateFingerprint({})).toBeUndefined()
  expect(computeTemplateFingerprint(undefined)).toBeUndefined()
})
