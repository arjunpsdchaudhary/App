import {collectBarSeries} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/hooks/useVictoryBarInteractions';
import getYKey from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getYKey';

import type {TNode} from '@native-html/render';

import createMock from '../../../utils/createMock';

function createNode(tagName: string, attributes: Record<string, string> = {}, children: TNode[] = []): TNode {
    const node = createMock<TNode>({tagName, attributes, children, nodeIndex: 0});
    for (const [index, child] of children.entries()) {
        Object.assign(child, {parent: node, nodeIndex: index});
    }
    return node;
}

describe('collectBarSeries', () => {
    it('collects horizontal grouped bars in the reversed order they are rendered', () => {
        // Given a horizontal bar group whose HTML lists the first series before the second
        const firstBar = createNode('victorybar', {barwidth: '16'});
        const secondBar = createNode('victorybar', {barwidth: '16'});
        const group = createNode('victorygroup', {horizontal: '', offset: '18'}, [firstBar, secondBar]);
        const renderedOrder = [getYKey(secondBar), getYKey(firstBar)];

        // When the bar series config is collected for hit testing
        const config = collectBarSeries([group], true);

        // Then each bar carries the group order used by VictoryChartBarGroup, which renders children reversed
        expect(config).toEqual({
            [getYKey(firstBar)]: {
                group: {
                    yKeys: renderedOrder,
                    index: 1,
                    barWidth: 16,
                    offsetAttribute: '18',
                },
            },
            [getYKey(secondBar)]: {
                group: {
                    yKeys: renderedOrder,
                    index: 0,
                    barWidth: 16,
                    offsetAttribute: '18',
                },
            },
        });
    });

    it('collects the grouped bar from the exact Concierge horizontal payload', () => {
        // Given the grouped horizontal bar Concierge sends for a single series
        const bar = createNode('victorybar', {
            barwidth: '16',
            data: '[{x:0,y:12},{x:1,y:80},{x:2,y:25920}]',
        });
        const group = createNode('victorygroup', {horizontal: '', offset: '18'}, [bar]);
        const chart = createNode('victorychart', {horizontal: ''}, [group]);

        // When the chart's bar series are collected
        const config = collectBarSeries(chart.children, true);

        // Then the grouped bar is interactive with its width and group offset preserved
        expect(config).toEqual({
            [getYKey(bar)]: {
                group: {
                    yKeys: [getYKey(bar)],
                    index: 0,
                    barWidth: 16,
                    offsetAttribute: '18',
                },
            },
        });
    });

    it('keeps standalone horizontal bars non-interactive', () => {
        // Given a standalone horizontal bar outside a group
        const bar = createNode('victorybar', {barwidth: '16'});

        // When the chart's bar series are collected for horizontal interactions
        const config = collectBarSeries([bar], true);

        // Then the standalone bar is excluded
        expect(config).toEqual({});
    });

    it('preserves vertical collection for standalone bars and vertical groups', () => {
        // Given a vertical standalone bar and a vertical group
        const standaloneBar = createNode('victorybar', {barwidth: '12'});
        const firstGroupedBar = createNode('victorybar', {barwidth: '20'});
        const secondGroupedBar = createNode('victorybar', {barwidth: '20'});
        const group = createNode('victorygroup', {offset: '8'}, [firstGroupedBar, secondGroupedBar]);
        const renderedOrder = [getYKey(secondGroupedBar), getYKey(firstGroupedBar)];

        // When vertical series are collected
        const config = collectBarSeries([standaloneBar, group], false);

        // Then the standalone bar is still collected and grouped bars use the same reversed render order
        expect(config).toEqual({
            [getYKey(standaloneBar)]: {barWidth: 12},
            [getYKey(firstGroupedBar)]: {
                group: {
                    yKeys: renderedOrder,
                    index: 1,
                    barWidth: 20,
                    offsetAttribute: '8',
                },
            },
            [getYKey(secondGroupedBar)]: {
                group: {
                    yKeys: renderedOrder,
                    index: 0,
                    barWidth: 20,
                    offsetAttribute: '8',
                },
            },
        });
    });

    it('keeps skipping horizontal groups inside a vertical chart', () => {
        // Given a vertical chart containing a group marked horizontal
        const bar = createNode('victorybar', {barwidth: '16'});
        const group = createNode('victorygroup', {horizontal: ''}, [bar]);

        // When vertical series are collected
        const config = collectBarSeries([group], false);

        // Then the horizontal group is still excluded
        expect(config).toEqual({});
    });
});
