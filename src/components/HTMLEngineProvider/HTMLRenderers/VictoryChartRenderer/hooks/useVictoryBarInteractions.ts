/**
 * Manages hover/tap interactions on Victory bar charts, providing hit-testing
 * against rendered bars, tooltip state, and click-through navigation to search.
 */
import {useChartInteractions} from '@components/Charts/hooks';
import type {HitTestArgs, ResolveTargetIndexArgs} from '@components/Charts/hooks';
import {X_KEY} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/constants';
import {useVictoryChartContext} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/context/VictoryChartContext';
import type {CartesianChartData, PolarChartData, YKey} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';
import getBarGroupChildren from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getBarGroupChildren';
import getChartPointMetadataKey from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getChartPointMetadataKey';
import {
    getVictoryBarInteractionGeometry,
    isCursorInHorizontalBar,
    isCursorInVerticalBar,
} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarInteractionGeometry';
import type {BarSeriesLayoutConfig} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarInteractionGeometry';
import getVictoryBarTooltipData from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarTooltipData';
import getYKey from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getYKey';
import {parseAttributeAsNumber} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/parseAttribute';
import {useSearchQueryActions} from '@components/Search/SearchContext';

import useLocalize from '@hooks/useLocalize';

import Navigation from '@libs/Navigation/Navigation';
import {buildSearchQueryJSON} from '@libs/SearchQueryUtils';

import ROUTES from '@src/ROUTES';

import type {TNode} from '@native-html/render';
import type {CartesianChartRenderArg} from 'victory-native';

import {useState} from 'react';
import {useAnimatedReaction, useSharedValue} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';

type BarSeriesConfig = Partial<Record<YKey, BarSeriesLayoutConfig>>;

type InteractiveBar = {
    xValue: CartesianChartData[typeof X_KEY];
    yKey: YKey;
    label: string;
    value: number;
    currency?: string;
    searchQuery?: string;
};

function isCartesianChartData(row: CartesianChartData | PolarChartData): row is CartesianChartData {
    return X_KEY in row;
}

function collectBarSeries(children: readonly TNode[], isHorizontal: boolean): BarSeriesConfig {
    const config: BarSeriesConfig = {};

    const visit = (node: TNode) => {
        if (node.tagName === 'victorybar') {
            // Horizontal charts currently only support bar groups; standalone bars stay non-interactive.
            if (!isHorizontal) {
                config[getYKey(node)] = {barWidth: parseAttributeAsNumber(node.attributes.barwidth)};
            }
            return;
        }
        const isHorizontalGroup = 'horizontal' in node.attributes && node.attributes.horizontal !== 'false';
        if (node.tagName !== 'victorygroup' || (!isHorizontal && isHorizontalGroup)) {
            return;
        }
        const barChildren = getBarGroupChildren(node.children);
        const groupYKeys = barChildren.map(getYKey);
        const firstBarChild = barChildren.at(0);
        const firstBarWidth = firstBarChild ? parseAttributeAsNumber(firstBarChild.attributes.barwidth) : undefined;

        for (let index = 0; index < barChildren.length; index++) {
            const child = barChildren.at(index);
            if (!child) {
                continue;
            }

            config[getYKey(child)] = {
                group: {
                    yKeys: groupYKeys,
                    index,
                    barWidth: firstBarWidth,
                    offsetAttribute: node.attributes.offset,
                },
            };
        }
    };

    for (const child of children) {
        visit(child);
    }

    return config;
}

function buildInteractiveBars(rows: CartesianChartData[], yKeys: YKey[], barSeriesConfig: BarSeriesConfig, pointMetadata: ReturnType<typeof useVictoryChartContext>['pointMetadata']) {
    const interactiveBars: InteractiveBar[] = [];

    for (const row of rows) {
        const xValue = row[X_KEY];
        for (const yKey of yKeys) {
            if (!(yKey in barSeriesConfig) || typeof row[yKey] !== 'number') {
                continue;
            }

            const metadata = pointMetadata[yKey]?.[getChartPointMetadataKey(xValue)];
            if (!metadata?.label && !metadata?.searchQuery) {
                continue;
            }

            interactiveBars.push({
                xValue,
                yKey,
                label: metadata.label ?? String(xValue),
                value: row[yKey],
                currency: metadata.currency,
                searchQuery: metadata.searchQuery,
            });
        }
    }

    return interactiveBars;
}

function getVisibleBarValues(rows: CartesianChartData[], yKeys: YKey[], barSeriesConfig: BarSeriesConfig) {
    const values: number[] = [];

    for (const row of rows) {
        for (const yKey of yKeys) {
            if (!(yKey in barSeriesConfig) || typeof row[yKey] !== 'number') {
                continue;
            }

            values.push(row[yKey]);
        }
    }

    return values;
}

function useVictoryBarInteractions() {
    const {tnode, data, yKeys, pointMetadata, isHorizontal: chartIsHorizontal, pixelScale} = useVictoryChartContext();
    const isHorizontal = chartIsHorizontal ?? false;
    const {numberFormat} = useLocalize();
    const {getSearchKeyForQuery} = useSearchQueryActions();
    const rows = Object.values(data).filter(isCartesianChartData);
    const barSeriesConfig = collectBarSeries(tnode.children, isHorizontal);
    const interactiveBars = buildInteractiveBars(rows, yKeys, barSeriesConfig, pointMetadata);
    const visibleBarValues = getVisibleBarValues(rows, yKeys, barSeriesConfig);
    const pointWidth = useSharedValue<number[]>([]);
    const hasSearchQuery = useSharedValue<number[]>([]);
    const chartBottom = useSharedValue(0);
    const yZero = useSharedValue(0);
    const xZero = useSharedValue(0);

    const checkIsOverBar = (args: HitTestArgs) => {
        'worklet';

        const width = pointWidth.get().at(args.targetIndex) ?? 0;
        if (isHorizontal) {
            return isCursorInHorizontalBar(args.cursorX, args.cursorY, args.targetX, args.targetY, width, xZero.get());
        }
        return isCursorInVerticalBar(args.cursorX, args.cursorY, args.targetX, args.targetY, width, yZero.get());
    };

    const checkIsClickableBar = (args: HitTestArgs) => {
        'worklet';

        return checkIsOverBar(args) && (hasSearchQuery.get().at(args.targetIndex) ?? 0) === 1;
    };

    const resolveBarTargetIndex = (args: ResolveTargetIndexArgs) => {
        'worklet';

        const xs = args.pointX;
        const ys = args.pointY;
        const widths = pointWidth.get();
        const zero = isHorizontal ? xZero.get() : yZero.get();
        let bestIndex = -1;
        let bestDistance = Infinity;

        for (let i = 0; i < xs.length; i++) {
            const width = widths.at(i) ?? 0;
            if (!Number.isFinite(width) || width <= 0) {
                continue;
            }

            const targetX = xs.at(i) ?? 0;
            const targetY = ys.at(i) ?? 0;
            const isHit = isHorizontal
                ? isCursorInHorizontalBar(args.cursorX, args.cursorY, targetX, targetY, width, zero)
                : isCursorInVerticalBar(args.cursorX, args.cursorY, targetX, targetY, width, zero);

            if (!isHit) {
                continue;
            }

            const distance = isHorizontal ? Math.abs(args.cursorY - (targetY + width / 2)) : Math.abs(args.cursorX - targetX);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = i;
            }
        }

        return bestIndex;
    };

    const navigateToBarSearch = (index: number) => {
        const searchQuery = interactiveBars.at(index)?.searchQuery;
        if (!searchQuery) {
            return;
        }
        // The bar carries an arbitrary query, so the key it belongs to has to be resolved from that query.
        Navigation.navigate(ROUTES.SEARCH_ROOT.getRoute({query: searchQuery, searchKey: getSearchKeyForQuery(buildSearchQueryJSON(searchQuery))}));
    };

    const {customGestures, setPointPositions, matchedIndex, isTooltipActive, isCursorOverClickable, initialTooltipPosition, onChartMoved, dismissTooltip} = useChartInteractions({
        handlePress: navigateToBarSearch,
        checkIsOver: checkIsOverBar,
        checkIsClickable: checkIsClickableBar,
        resolveTargetIndex: resolveBarTargetIndex,
        chartBottom,
        yZero,
        shouldPinTooltipOnTouch: false,
    });

    const [activeBarIndex, setActiveBarIndex] = useState(-1);
    useAnimatedReaction(
        () => matchedIndex.get(),
        (index) => {
            scheduleOnRN(setActiveBarIndex, index);
        },
    );

    const activeBar = activeBarIndex >= 0 ? interactiveBars.at(activeBarIndex) : undefined;
    const activeTooltipData = getVictoryBarTooltipData(activeBar, visibleBarValues, numberFormat);

    const syncBarPositions = (renderArgs: CartesianChartRenderArg<CartesianChartData, YKey>) => {
        const {points, chartBounds, yScale, xScale} = renderArgs;
        const xs: number[] = [];
        const ys: number[] = [];
        const widths: number[] = [];
        const searchQueryFlags: number[] = [];

        for (const bar of interactiveBars) {
            const seriesPoints = points[bar.yKey];
            const point = seriesPoints?.find((candidate) => candidate.xValue === bar.xValue);
            const geometry = point ? getVictoryBarInteractionGeometry(point, chartBounds, seriesPoints.length, barSeriesConfig[bar.yKey], pixelScale, isHorizontal) : undefined;

            xs.push(geometry?.x ?? 0);
            ys.push(geometry?.y ?? 0);
            widths.push(geometry?.width ?? 0);
            searchQueryFlags.push(geometry && bar.searchQuery ? 1 : 0);
        }

        setPointPositions(xs, ys);
        pointWidth.set(widths);
        hasSearchQuery.set(searchQueryFlags);
        chartBottom.set(chartBounds.bottom);
        if (isHorizontal) {
            // The shared tooltip positions itself above min(targetY, yZero), so horizontal charts anchor yZero
            // below the plot while hit-testing uses the clamped x-axis zero baseline.
            yZero.set(chartBounds.bottom);
            xZero.set(Math.min(chartBounds.right, Math.max(chartBounds.left, xScale(0))));
        } else {
            yZero.set(Math.max(chartBounds.top, yScale(0)));
        }
    };

    return {
        customGestures,
        syncBarPositions,
        hasInteractiveBars: interactiveBars.length > 0,
        activeTooltipData,
        hasTooltipLabels: interactiveBars.some((bar) => !!bar.label),
        isTooltipActive,
        isCursorOverClickable,
        initialTooltipPosition,
        onChartMoved,
        dismissTooltip,
    };
}

export default useVictoryBarInteractions;
export {collectBarSeries};
