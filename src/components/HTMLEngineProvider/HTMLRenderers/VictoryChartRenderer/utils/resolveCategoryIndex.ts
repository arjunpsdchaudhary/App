import type {ProcessNodeResult} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';

const TRUNCATION_SUFFIXES = ['…', '...'];

/**
 * When a chart category label is truncated with an ellipsis, the bar data `x` value
 * still uses the full label. Match truncated display labels to their full data values.
 */
function stripTruncationSuffix(category: string): string {
    for (const suffix of TRUNCATION_SUFFIXES) {
        if (category.endsWith(suffix)) {
            return category.slice(0, -suffix.length);
        }
    }
    return category;
}

function resolveCategoryIndex(categories: ProcessNodeResult['categories'], dataCategory: string): number {
    return (
        categories?.findIndex((category) => {
            if (category === dataCategory) {
                return true;
            }
            const prefix = stripTruncationSuffix(category);
            return prefix !== category && dataCategory.startsWith(prefix);
        }) ?? -1
    );
}

/**
 * Returns a full category label for a category index, preferring the original data category when
 * the categories attribute only holds its truncated display label.
 */
function resolveCategoryLabel(categories: ProcessNodeResult['categories'], categoryIndex: number, dataCategory?: string): string | undefined {
    if (!Number.isInteger(categoryIndex) || categoryIndex < 0) {
        return undefined;
    }
    const category = categories?.at(categoryIndex);
    if (!category) {
        return undefined;
    }
    if (!dataCategory) {
        return category;
    }
    const prefix = stripTruncationSuffix(category);
    if (prefix !== category && dataCategory.startsWith(prefix)) {
        return dataCategory;
    }
    return category;
}

export default resolveCategoryIndex;
export {resolveCategoryLabel};
