import type { SerializedProps, JSXSerializedValue, FunctionSerializedValue } from '../../../kernel/framework'

import { extractComponentNamesFromJSXSource, hasFunctionHandlersInJSX } from './jsx'

export function isJSXSerializedValue(
  value: unknown,
): value is JSXSerializedValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__isJSX' in value &&
    (value as JSXSerializedValue).__isJSX === true
  )
}

/** Type guard for function serialized values */
export function isFunctionSerializedValue(
  value: unknown,
): value is FunctionSerializedValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__isFunction' in value &&
    (value as FunctionSerializedValue).__isFunction === true
  )
}

/** Type guard for Date serialized values */
export function isDateSerializedValue(
  value: unknown,
): value is { __isDate: true; iso: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__isDate' in value &&
    (value as { __isDate?: unknown }).__isDate === true
  )
}

/**
 * Type guard for non-plain object markers (Map, Set, class instances) that the
 * runtime could not serialize into a story-safe value.
 */
export function isUnserializableObjectValue(
  value: unknown,
): value is { __isObject: true; name?: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__isObject' in value &&
    (value as { __isObject?: unknown }).__isObject === true
  )
}

/** Check if props contain any JSX values */
export function hasAnyJSXProps(props: SerializedProps): boolean {
  for (const value of Object.values(props)) {
    if (isJSXSerializedValue(value)) return true
    if (
      typeof value === 'object' &&
      value !== null &&
      !isJSXSerializedValue(value)
    ) {
      if (hasAnyJSXProps(value as SerializedProps)) return true
    }
  }
  return false
}

/** Check if props contain any function values */
export function hasAnyFunctionProps(props: SerializedProps): boolean {
  for (const value of Object.values(props)) {
    if (isFunctionSerializedValue(value)) return true
    if (isJSXSerializedValue(value) && hasFunctionHandlersInJSX(value.source))
      return true
    if (
      typeof value === 'object' &&
      value !== null &&
      !isJSXSerializedValue(value)
    ) {
      if (hasAnyFunctionProps(value as SerializedProps)) return true
    }
  }
  return false
}

/** Collect component references from serialized props */
export function collectComponentRefs(
  props: SerializedProps,
  refs: Set<string>,
): void {
  for (const value of Object.values(props)) {
    if (isJSXSerializedValue(value)) {
      for (const ref of value.componentRefs) {
        refs.add(ref)
      }
      const sourceRefs = extractComponentNamesFromJSXSource(value.source)
      for (const ref of sourceRefs) {
        refs.add(ref)
      }
    } else if (typeof value === 'object' && value !== null) {
      collectComponentRefs(value as SerializedProps, refs)
    }
  }
}
