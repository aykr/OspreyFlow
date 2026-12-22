// d3 and d3-sankey ship no types of their own and the repository carries no @types for them (nothing is downloaded for this page), so
// the parts the explorer uses are declared here, as far as it uses them.
declare module "d3" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type Selection = any;
  export function select(node: Element): Selection;
}
declare module "d3-sankey" {
  export interface LaidNode {
    index: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    value: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }
  export interface LaidLink {
    width: number;
    source: LaidNode;
    target: LaidNode;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }
  export interface Layout {
    nodeId(f: (n: LaidNode) => number): Layout;
    nodeWidth(w: number): Layout;
    nodePadding(p: number): Layout;
    extent(e: [[number, number], [number, number]]): Layout;
    iterations(n: number): Layout;
    (graph: { nodes: object[]; links: object[] }): { nodes: LaidNode[]; links: LaidLink[] };
  }
  export function sankey(): Layout;
  export function sankeyLinkHorizontal(): (l: LaidLink) => string;
}
