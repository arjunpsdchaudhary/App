import type {YKey} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';
import {
    getVictoryBarInteractionGeometry,
    isCursorInHorizontalBar,
    isCursorInVerticalBar,
} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarInteractionGeometry';

import type {ChartBounds, PointsArray} from 'victory-native';

const chartBounds: ChartBounds = {
    left: 0,
    right: 400,
    top: 0,
    bottom: 300,
};

function buildPoint(x: number, y: number): PointsArray[number] {
    return {
        x,
        xValue: 'Jan',
        y,
        yValue: 10,
    };
}

describe('getVictoryBarInteractionGeometry', () => {
    it('should scale an explicit bar width with the scale the chart is rendered at', () => {
        // Given a bar series that declares a 20px bar width, in a chart rendered at half its design size
        const seriesConfig = {barWidth: 20};

        // When the hit-test geometry is computed for the rendered chart
        const geometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 5, seriesConfig, 0.5);

        // Then the hit area is as wide as the bar that is drawn, which is scaled the same way
        expect(geometry?.width).toBe(10);
    });

    it('should scale grouped bar widths and offsets with the scale the chart is rendered at', () => {
        // Given two grouped bars that declare a width and a group offset in design pixels
        const yKeys = ['y0', 'y1'] as YKey[];
        const group = {yKeys, index: 1, barWidth: 20, offsetAttribute: '24'};
        const designGeometry = getVictoryBarInteractionGeometry(buildPoint(200, 80), chartBounds, 2, {group});

        // When the same chart is rendered at half its design size, with its bounds and points halved
        const scaledBounds: ChartBounds = {left: 0, right: 200, top: 0, bottom: 150};
        const scaledGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 40), scaledBounds, 2, {group}, 0.5);

        // Then the hit area is the design one at half size, so it stays on the drawn bar
        expect(scaledGeometry?.width).toBeCloseTo((designGeometry?.width ?? 0) / 2);
        expect(scaledGeometry?.x).toBeCloseTo((designGeometry?.x ?? 0) / 2);
    });

    it('uses the same fallback width formula as victory-native Bar', () => {
        const geometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 5);

        expect(geometry?.width).toBe(70);
        expect(geometry?.x).toBe(100);
    });

    it('offsets grouped bars to their rendered side-by-side centers', () => {
        const yKeys = ['y0', 'y1'] as YKey[];
        const firstGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 2, {
            group: {
                yKeys,
                index: 0,
            },
        });
        const secondGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 120), chartBounds, 2, {
            group: {
                yKeys,
                index: 1,
            },
        });

        expect(firstGeometry?.x).toBeLessThan(100);
        expect(secondGeometry?.x).toBeGreaterThan(100);
        expect(firstGeometry?.x).not.toBe(secondGeometry?.x);
        expect(firstGeometry?.width).toBe(secondGeometry?.width);
    });

    it('mirrors explicit grouped bar width and offset attributes', () => {
        const yKeys = ['y0', 'y1'] as YKey[];
        const firstGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), chartBounds, 2, {
            group: {
                yKeys,
                index: 0,
                barWidth: 20,
                offsetAttribute: '30',
            },
        });
        const secondGeometry = getVictoryBarInteractionGeometry(buildPoint(100, 120), chartBounds, 2, {
            group: {
                yKeys,
                index: 1,
                barWidth: 20,
                offsetAttribute: '30',
            },
        });

        expect(firstGeometry?.x).toBe(85);
        expect(secondGeometry?.x).toBe(115);
        expect(firstGeometry?.width).toBe(20);
        expect(secondGeometry?.width).toBe(20);
    });

    it('hit-tests negative bars against the zero baseline instead of the chart bottom', () => {
        expect(isCursorInVerticalBar(100, 225, 100, 250, 40, 200)).toBe(true);
        expect(isCursorInVerticalBar(100, 275, 100, 250, 40, 200)).toBe(false);
    });

    it('uses the category axis bounds for horizontal bar thickness and returns the top edge', () => {
        // Given an ungrouped horizontal bar in a chart with a 300px tall category axis
        const point = buildPoint(250, 80);

        // When the hit-test geometry is computed
        const geometry = getVictoryBarInteractionGeometry(point, chartBounds, 5, undefined, 1, true);

        // Then the thickness comes from the Y axis and y is the bar's top edge, not its center
        expect(geometry).toEqual({
            x: 250,
            y: 53.75,
            width: 52.5,
        });
    });

    it('scales an explicit horizontal bar thickness and centers it on the category row', () => {
        // Given a horizontal bar with a 20px design width rendered at half size
        const seriesConfig = {barWidth: 20};

        // When the hit-test geometry is computed for the scaled chart
        const geometry = getVictoryBarInteractionGeometry(buildPoint(100, 80), {left: 0, right: 200, top: 0, bottom: 150}, 5, seriesConfig, 0.5, true);

        // Then the thickness is scaled and the top edge is shifted down by half of it
        expect(geometry).toEqual({
            x: 100,
            y: 75,
            width: 10,
        });
    });

    it('offsets grouped horizontal bars along the category axis and aligns scaling', () => {
        // Given two horizontal grouped bars with explicit thickness and offset
        const yKeys = ['y0', 'y1'] as YKey[];
        const group = {yKeys, index: 1, barWidth: 16, offsetAttribute: '18'};
        const designGeometry = getVictoryBarInteractionGeometry(buildPoint(250, 150), chartBounds, 3, {group}, 1, true);

        // When the same chart is rendered at half design size
        const scaledGeometry = getVictoryBarInteractionGeometry(buildPoint(125, 75), {left: 0, right: 200, top: 0, bottom: 150}, 3, {group}, 0.5, true);

        // Then the second bar sits below the row center and the scaled geometry is half the design geometry
        expect(designGeometry).toEqual({
            x: 250,
            y: 151,
            width: 16,
        });
        expect(scaledGeometry?.y).toBeCloseTo((designGeometry?.y ?? 0) / 2);
        expect(scaledGeometry?.x).toBe(125);
        expect(scaledGeometry?.width).toBe(8);
    });

    it('places grouped horizontal bars on opposite sides of the category row center', () => {
        // Given two grouped horizontal bars sharing a row
        const yKeys = ['y0', 'y1'] as YKey[];
        const firstGeometry = getVictoryBarInteractionGeometry(
            buildPoint(250, 150),
            chartBounds,
            3,
            {
                group: {yKeys, index: 0, barWidth: 16, offsetAttribute: '18'},
            },
            1,
            true,
        );
        const secondGeometry = getVictoryBarInteractionGeometry(
            buildPoint(250, 150),
            chartBounds,
            3,
            {
                group: {yKeys, index: 1, barWidth: 16, offsetAttribute: '18'},
            },
            1,
            true,
        );

        // Then they have the same thickness, different top edges, and are separated by a row gap
        expect(firstGeometry?.width).toBe(secondGeometry?.width);
        expect(firstGeometry?.y).toBeLessThan(150);
        expect(secondGeometry?.y).toBeGreaterThan(150);
        expect(firstGeometry?.y).not.toBe(secondGeometry?.y);
    });

    it('accepts horizontal hit tests only between the zero baseline and the bar endpoint', () => {
        // Given a positive horizontal bar ending at x=250 from a zero baseline at x=100
        expect(isCursorInHorizontalBar(150, 45, 250, 40, 20, 100)).toBe(true);

        // Then cursors before the baseline or beyond the endpoint are rejected, as are cursors outside the Y band
        expect(isCursorInHorizontalBar(99, 45, 250, 40, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(251, 45, 250, 40, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(150, 39, 250, 40, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(150, 61, 250, 40, 20, 100)).toBe(false);
    });

    it('hit-tests negative horizontal bars against the zero baseline', () => {
        // Given a negative horizontal bar ending at x=20 from a zero baseline at x=100
        expect(isCursorInHorizontalBar(50, 45, 20, 40, 20, 100)).toBe(true);

        // Then the span still runs between the baseline and the endpoint, in either order
        expect(isCursorInHorizontalBar(120, 45, 20, 40, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(19, 45, 20, 40, 20, 100)).toBe(false);
    });

    it('treats horizontal bar boundaries as inclusive and rejects row gaps', () => {
        // Given two horizontal bars on adjacent rows with a gap between them
        const first = getVictoryBarInteractionGeometry(buildPoint(250, 50), chartBounds, 3, {barWidth: 20}, 1, true);
        const second = getVictoryBarInteractionGeometry(buildPoint(250, 100), chartBounds, 3, {barWidth: 20}, 1, true);

        // Then the edges of each bar and its endpoints are hit, while row gaps and beyond-endpoint positions are missed
        expect(isCursorInHorizontalBar(100, first?.y ?? 0, 250, first?.y ?? 0, 20, 100)).toBe(true);
        expect(isCursorInHorizontalBar(250, (first?.y ?? 0) + 20, 250, first?.y ?? 0, 20, 100)).toBe(true);
        expect(isCursorInHorizontalBar(150, 70, 250, first?.y ?? 0, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(150, 70, 250, second?.y ?? 0, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(251, first?.y ?? 0, 250, first?.y ?? 0, 20, 100)).toBe(false);
        expect(isCursorInHorizontalBar(99, first?.y ?? 0, 250, first?.y ?? 0, 20, 100)).toBe(false);
    });

    it('rejects zero and invalid horizontal bar thickness', () => {
        // Given valid horizontal bar coordinates
        // When the thickness is zero, negative, or not a number
        // Then the hit test rejects the bar instead of matching a degenerate or invalid band
        expect(isCursorInHorizontalBar(150, 45, 250, 40, 0, 100)).toBe(false);
        expect(isCursorInHorizontalBar(150, 45, 250, 40, -10, 100)).toBe(false);
        expect(isCursorInHorizontalBar(150, 45, 250, 40, Number.NaN, 100)).toBe(false);
    });
});
