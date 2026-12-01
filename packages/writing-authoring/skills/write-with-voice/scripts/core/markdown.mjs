// Shared fenced-code boundaries for auditing, style sections and document protection.
export function openingFence(line) {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line.replace(/\r?\n$/, ''))
  if (!match || (match[1][0] === '`' && match[2].includes('`'))) return null
  return match[1]
}

export function closesFence(line, fence) {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line.replace(/\r?\n$/, ''))
  return !!match && match[1][0] === fence[0] && match[1].length >= fence.length
}
