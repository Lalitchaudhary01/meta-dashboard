export function renderManagedTemplateBody(
  body: string,
  sampleValues: Record<string, string>
): string {
  return body.replace(/\{\{(\d+)\}\}/g, (full, key: string) => {
    const val = sampleValues[key]?.trim();
    return val ? val : full;
  });
}

