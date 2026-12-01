import { createElement, type ReactNode } from "react";
import { parseHtml, type HtmlNode } from "@/lib/safe-html";

/*
  Shows HTML that came from the client's content platform (a WordPress post, a Shopify
  product description). The HTML is read into a tree of allowed tags (lib/safe-html.ts) and
  built as React elements. Scripts, styles, embeds, classes and inline styles are dropped.
  Style the content from the wrapper's className.
*/
function build(nodes: HtmlNode[]): ReactNode[] {
  return nodes.map((node, i) => {
    if (typeof node === "string") return node;
    const props = { ...node.props, key: i };
    return node.children.length ? createElement(node.tag, props, ...build(node.children)) : createElement(node.tag, props);
  });
}

export function SafeHtml({ html, className }: { html: string; className?: string }) {
  return <div className={className}>{build(parseHtml(html))}</div>;
}
