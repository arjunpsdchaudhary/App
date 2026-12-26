import BAR_INNER_PADDING from '@components/Charts/barChartConstants';
import type {YKey} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';

import type {ChartBounds, PointsArray} from 'victory-native';

import parseOffset from './parseOffset';
import scalePixels from './scalePixels';

const DEFAULT_BETWEEN_GROUP_PADDING = 0.25;

type BarGroupLayoutConfig = {
    yKeys: YKey[];
    index: number;
    barWidth?: number;
    offsetAttribute?: string;
};

type BarSeriesLayoutConfig = {
    barWidth?: number;
    group?: BarGroupLayoutConfig;
};

type BarInteractionGeometry = {
    x: number;
    y: number;
    width: number;
};

function getBarAxisSize(chartBounds: ChartBounds, isHorizontal: boolean): number {
    return isHorizontal ? chartBounds.bottom - chartBounds.top : chartBounds.right - chartBounds.left;
}

function getUngroupedBarWidth(chartBounds: ChartBounds, pointCount: number, customBarWidth: number | undefined, isHorizontal: boolean): number {
    if (customBarWidth !== undefined) {
        return customBarWidth;
    }

    if (pointCount <= 0) {
        return 0;
    }

    const domainWidth = getBarAxisSize(chartBounds, isHorizontal);
    const denominator = pointCount - 1 <= 0 ? pointCount : pointCount - 1;
    return ((1 - BAR_INNER_PADDING) * domainWidth) / denominator;
}

function getGroupedBarGeometry(
    chartBounds: ChartBounds,
    pointCount: number,
    group: BarGroupLayoutConfig,
    pixelScale: number,
    isHorizontal: boolean,
): Pick<BarInteractionGeometry, 'width'> & {centerOffset: number} {
    const groupCount = group.yKeys.length;
    const boundSize = getBarAxisSize(chartBounds, isHorizontal);
    const barWidth = scalePixels(group.barWidth, pixelScale);
    const betweenGroupPadding = barWidth ? parseOffset(group.offsetAttribute ?? '', chartBounds, groupCount, barWidth, pointCount, isHorizontal, pixelScale) : DEFAULT_BETWEEN_GROUP_PADDING;
    const groupWidth = ((1 - betweenGroupPadding) * boundSize) / Math.max(1, pointCount);
    const width = barWidth ?? ((1 - BAR_INNER_PADDING) * groupWidth) / Math.max(1, groupCount);
    const gapWidth = (groupWidth - width * groupCount) / Math.max(1, groupCount - 1);
    const centerOffset = -groupWidth / 2 + group.index * (width + gapWidth) + width / 2;

    return {width, centerOffset};
}

/**
 * Returns where a bar is drawn, for hit testing. `barWidth` and the group offset in `seriesConfig` are the raw
 * chart attributes, so `pixelScale` must be the factor the chart is rendered at, as it is for the bars themselves.
 */
function getVictoryBarInteractionGeometry(
    point: PointsArray[number],
    chartBounds: ChartBounds,
    pointCount: number,
    seriesConfig?: BarSeriesLayoutConfig,
    pixelScale = 1,
    isHorizontal = false,
): BarInteractionGeometry | undefined {
    if (typeof point.x !== 'number' || !Number.isFinite(point.x) || typeof point.y !== 'number' || !Number.isFinite(point.y)) {
        return;
    }

    if (seriesConfig?.group) {
        const groupedGeometry = getGroupedBarGeometry(chartBounds, pointCount, seriesConfig.group, pixelScale, isHorizontal);
        if (isHorizontal) {
            return {
                x: point.x,
                y: point.y + groupedGeometry.centerOffset - groupedGeometry.width / 2,
                width: groupedGeometry.width,
            };
        }
        return {
            x: point.x + groupedGeometry.centerOffset,
            y: point.y,
            width: groupedGeometry.width,
        };
    }

    const width = getUngroupedBarWidth(chartBounds, pointCount, scalePixels(seriesConfig?.barWidth, pixelScale), isHorizontal);
    return {
        x: point.x,
        y: isHorizontal ? point.y - width / 2 : point.y,
        width,
    };
}

function isCursorInVerticalBar(cursorX: number, cursorY: number, targetX: number, targetY: number, width: number, yZero: number): boolean {
    'worklet';

    if (!Number.isFinite(width) || width <= 0) {
        return false;
    }

    const barLeft = targetX - width / 2;
    const barRight = targetX + width / 2;
    const barTop = Math.min(targetY, yZero);
    const barBottom = Math.max(targetY, yZero);

    return cursorX >= barLeft && cursorX <= barRight && cursorY >= barTop && cursorY <= barBottom;
}

/**
 * Hit-tests a horizontal bar whose `targetY` is its top edge, `thickness` is its height, and which spans
 * from `xZero` to `targetX` (in either order, so positive and negative bars both work).
 */
function isCursorInHorizontalBar(cursorX: number, cursorY: number, targetX: number, targetY: number, thickness: number, xZero: number): boolean {
    'worklet';

    if (!Number.isFinite(thickness) || thickness <= 0) {
        return false;
    }
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY) || !Number.isFinite(xZero)) {
        return false;
    }

    const barStartX = Math.min(targetX, xZero);
    const barEndX = Math.max(targetX, xZero);
    const barTop = targetY;
    const barBottom = targetY + thickness;

    return cursorX >= barStartX && cursorX <= barEndX && cursorY >= barTop && cursorY <= barBottom;
}

export {getVictoryBarInteractionGeometry, isCursorInHorizontalBar, isCursorInVerticalBar};
export type {BarSeriesLayoutConfig};
