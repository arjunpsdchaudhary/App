/**
 * Returns a `<victorygroup>`'s bar children in rendered order, which is reversed from the HTML tree.
 */
import type {TNode} from '@native-html/render';

function getBarGroupChildren(children: readonly TNode[]): TNode[] {
    return children.filter((child) => child.tagName === 'victorybar').reverse();
}

export default getBarGroupChildren;
