import type { Html } from './html';

export type TableCell =
  | string
  | number
  | null
  | undefined
  | {
      text: Html | string | null | undefined;
      className?: string;
      sub?: string | null;
    };

export interface WordTable {
  keepWhole?: boolean;
  headNode?: Html;
  cols: string[];
  template: string;
  className?: string;
  items: { cells: TableCell[] }[];
}

export interface WordSection {
  title: string | null;
  no?: string;
  headClass?: string;
  newPage?: boolean;
  blocks: (
    | Html
    | null
    | false
    | { table: WordTable }
    | { keep: Html }
    | { newPage: boolean; node: Html }
  )[];
}
