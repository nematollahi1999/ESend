// Step 6: copies the CSS onto each element.
import juice from 'juice';

export function inlineCss(html: string, css: string): string {
  return juice.inlineContent(html, css, {
    // juice can write bgcolor="var(--…)", so we add these attributes ourselves in step 7.
    applyAttributesTableElements: false,
    applyWidthAttributes: false,
    applyHeightAttributes: false,
    // Step 7 needs the variables as they are.
    resolveCSSVariables: false,
    applyStyleTags: false,
    removeStyleTags: false,
  });
}
