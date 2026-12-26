// cspell:ignore testu

import processVictoryChartTree from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/parsers/processVictoryChartTree';
import parseVictoryAxisNode from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/parsers/victoryAxisParser';
import parseVictoryLegendNode from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/parsers/victoryLegendParser';
import parseVictoryPieNode from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/parsers/victoryPieParser';
import parseVictorySeriesNode from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/parsers/victorySeriesParser';
import type {ProcessNodeResult} from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/types';

import type {TNode} from '@native-html/render';

import createMock from '../../../utils/createMock';

function createNode(tagName: string, attributes: Record<string, string> = {}, children: TNode[] = []): TNode {
    const node = createMock<TNode>({tagName, attributes, children, nodeIndex: 0});
    for (const [index, child] of children.entries()) {
        Object.assign(child, {parent: node, nodeIndex: index});
    }
    return node;
}

// Each value parses to a non-array (raw string, number, object) that the old `?? []` guard let through.
const NON_ARRAY_DATA = ['oops', '5', '{}'];

describe('victoryLegendParser', () => {
    it.each(NON_ARRAY_DATA)('returns empty entries instead of throwing when data is %p', (data) => {
        const node = createNode('victorylegend', {data});
        const result = parseVictoryLegendNode(node);
        expect(result.legendItems?.at(0)?.entries).toEqual([]);
    });

    it('skips non-object entries', () => {
        const node = createNode('victorylegend', {data: "[null, 5, 'x', {name: 'A'}]"});
        const result = parseVictoryLegendNode(node);
        const entries = result.legendItems?.at(0)?.entries;
        expect(entries).toHaveLength(1);
        expect(entries?.at(0)?.text).toBe('A');
    });
});

describe('victorySeriesParser', () => {
    it.each(NON_ARRAY_DATA)('returns empty data instead of throwing when data is %p', (data) => {
        const node = createNode('victorybar', {data});
        const result = parseVictorySeriesNode(node, null, null);
        expect(result.data).toEqual({});
    });

    it('skips non-object points', () => {
        const node = createNode('victorybar', {data: "[null, 1, {x: 'Jan', y: 10}]"});
        const result = parseVictorySeriesNode(node, null, null);
        expect(Object.keys(result.data ?? {})).toEqual(['Jan']);
    });

    it('preserves point metadata by series and x value', () => {
        const node = createNode('victorybar', {data: "[{x: 1, y: 10, label: 'January 2026', currency: 'USD', searchQuery: 'type:expense date>=2026-01-01 date<2026-02-01'}]"});
        const result = parseVictorySeriesNode(node, null, null);
        const numberOneKey = 'number:1';

        expect(result.pointMetadata).toEqual({
            y0: {
                [numberOneKey]: {
                    label: 'January 2026',
                    currency: 'USD',
                    searchQuery: 'type:expense date>=2026-01-01 date<2026-02-01',
                },
            },
        });
    });

    it('uses labels attribute as fallback metadata', () => {
        const node = createNode('victorybar', {
            data: "[{x: 1, y: 10}, {x: 2, y: 20, label: 'Custom Feb'}]",
            labels: "['Fallback Jan', 'Fallback Feb']",
        });
        const result = parseVictorySeriesNode(node, null, null);
        const numberOneKey = 'number:1';
        const numberTwoKey = 'number:2';

        expect(result.pointMetadata).toEqual({
            y0: {
                [numberOneKey]: {
                    label: 'Fallback Jan',
                },
                [numberTwoKey]: {
                    label: 'Custom Feb',
                },
            },
        });
    });

    it('keeps metadata for separate series with the same x value', () => {
        const firstNode = createNode('victorybar', {data: "[{x: 1, y: 10, label: 'Current Jan'}]"});
        const secondNode = createNode('victorybar', {data: "[{x: 1, y: 20, label: 'Prior Jan'}]"});
        const tree = createNode('victorychart', {}, [firstNode, secondNode]);
        const result = processVictoryChartTree(tree, null, null);
        const firstSeriesKey = 'y0-0';
        const secondSeriesKey = 'y0-1';
        const numberOneKey = 'number:1';

        expect(result.pointMetadata).toEqual({
            [firstSeriesKey]: {
                [numberOneKey]: {
                    label: 'Current Jan',
                },
            },
            [secondSeriesKey]: {
                [numberOneKey]: {
                    label: 'Prior Jan',
                },
            },
        });
    });

    it('derives horizontal point labels from full categories and keys metadata by the canonical row x', () => {
        // Given a horizontal chart whose numeric x values index full category labels
        const categories = ['admin+testu@abdelhafidh.com', 'admin+testa@abdelhafidh.com', 'Saa Ge'];
        const root = createMock<ProcessNodeResult>({isHorizontal: true, categories});
        const node = createNode('victorybar', {data: '[{x: 0, y: 12}, {x: 1, y: 80}, {x: 2, y: 25920}]'});

        // When the series is parsed
        const result = parseVictorySeriesNode(node, null, root);

        // Then metadata uses the same numeric x keys as the rows and never falls back to axis tick labels
        const numberZeroKey = 'number:0';
        const numberOneKey = 'number:1';
        const numberTwoKey = 'number:2';
        const rowZeroKey = '0';
        const rowOneKey = '1';
        const rowTwoKey = '2';
        expect(result.pointMetadata).toEqual({
            y0: {
                [numberZeroKey]: {label: categories[0]},
                [numberOneKey]: {label: categories[1]},
                [numberTwoKey]: {label: categories[2]},
            },
        });
        expect(result.data).toEqual({
            [rowZeroKey]: {x: 0, y0: 12},
            [rowOneKey]: {x: 1, y0: 80},
            [rowTwoKey]: {x: 2, y0: 25920},
        });
    });

    it('normalizes horizontal string categories before keying metadata and rows', () => {
        // Given a horizontal chart whose point x values are category names
        const root = createMock<ProcessNodeResult>({isHorizontal: true, categories: ['Jan', 'Feb']});
        const node = createNode('victorybar', {data: "[{x: 'Feb', y: 20}]"});

        // When the series is parsed
        const result = parseVictorySeriesNode(node, null, root);

        // Then the row and metadata share the canonical category-index string key
        const rowOneKey = '1';
        const stringOneKey = 'string:1';
        expect(result.data).toEqual({
            [rowOneKey]: {x: '1', y0: 20},
        });
        expect(result.pointMetadata).toEqual({
            y0: {
                [stringOneKey]: {label: 'Feb'},
            },
        });
    });

    it('prefers explicit point labels and labels attributes over horizontal categories', () => {
        // Given horizontal points with explicit point, labels attribute, and category-only labels
        const root = createMock<ProcessNodeResult>({isHorizontal: true, categories: ['Category Jan', 'Category Feb']});
        const node = createNode('victorybar', {
            data: "[{x: 0, y: 10, label: 'Point Jan'}, {x: 1, y: 20}]",
            labels: "['Attribute Jan', 'Attribute Feb']",
        });

        // When the series is parsed
        const result = parseVictorySeriesNode(node, null, root);

        // Then the explicit point label wins, and the labels attribute wins over the category fallback
        const numberZeroKey = 'number:0';
        const numberOneKey = 'number:1';
        expect(result.pointMetadata).toEqual({
            y0: {
                [numberZeroKey]: {label: 'Point Jan'},
                [numberOneKey]: {label: 'Attribute Feb'},
            },
        });
    });

    it('uses the full data category when the categories attribute holds a truncated display label', () => {
        // Given a horizontal chart whose categories attribute is truncated for one row
        const root = createMock<ProcessNodeResult>({isHorizontal: true, categories: ['Employee E', 'Employee B (Mar…']});
        const node = createNode('victorybar', {data: "[{x: 'Employee B (Marketing/PR)', y: 28558}]"});

        // When the series is parsed
        const result = parseVictorySeriesNode(node, null, root);

        // Then the metadata keeps the full label rather than the truncated category display label
        const rowOneKey = '1';
        const stringOneKey = 'string:1';
        expect(result.data).toEqual({
            [rowOneKey]: {x: '1', y0: 28558},
        });
        expect(result.pointMetadata).toEqual({
            y0: {
                [stringOneKey]: {label: 'Employee B (Marketing/PR)'},
            },
        });
    });

    it('does not attach category labels to vertical series', () => {
        // Given a vertical chart with categories and no explicit point labels
        const root = createMock<ProcessNodeResult>({isHorizontal: false, categories: ['Jan', 'Feb']});
        const node = createNode('victorybar', {data: '[{x: 0, y: 10}]'});

        // When the series is parsed
        const result = parseVictorySeriesNode(node, null, root);

        // Then vertical metadata stays unset as before
        expect(result.pointMetadata).toEqual({});
    });
});

describe('victoryPieParser', () => {
    it.each(NON_ARRAY_DATA)('returns empty data instead of throwing when data is %p', (data) => {
        const node = createNode('victorypie', {data});
        const result = parseVictoryPieNode(node);
        expect(result.data).toEqual({});
    });

    it('does not throw when colorscale is non-array', () => {
        const node = createNode('victorypie', {data: "[{x: 'A', y: 1}]", colorscale: 'oops'});
        expect(() => parseVictoryPieNode(node)).not.toThrow();
    });

    it('skips non-object categories', () => {
        const node = createNode('victorypie', {data: "[null, 1, {x: 'A', y: 1}]"});
        const result = parseVictoryPieNode(node);
        expect(Object.keys(result.data ?? {})).toEqual(['A']);
    });
});

describe('victoryAxisParser', () => {
    it.each(NON_ARRAY_DATA)('does not throw when tickvalues/tickformat are non-array (%p) and the format callback is invoked', (data) => {
        const node = createNode('victoryaxis', {tickvalues: data, tickformat: data});
        const result = parseVictoryAxisNode(node, null, null);
        const formatLabel = result.xAxis?.formatXLabel;
        expect(formatLabel).toBeInstanceOf(Function);
        expect(() => formatLabel?.('Jan')).not.toThrow();
        expect(formatLabel?.('Jan')).toBe('Jan');
    });

    it('caps an oversized tickcount', () => {
        // Given an axis that asks for a billion ticks
        const node = createNode('victoryaxis', {dependentaxis: '', tickcount: '1000000000'});

        // When the axis is parsed
        const result = parseVictoryAxisNode(node, null, null);

        // Then the tick count is capped so victory-native does not try to generate every tick
        expect(result.yAxis?.at(0)?.tickCount).toBe(100);
    });

    it('keeps a tickcount within the cap', () => {
        // Given an axis that asks for a normal number of ticks
        const node = createNode('victoryaxis', {tickcount: '5'});

        // When the axis is parsed
        const result = parseVictoryAxisNode(node, null, null);

        // Then the requested tick count is used as is
        expect(result.xAxis?.tickCount).toBe(5);
    });
});

describe('processVictoryChartTree', () => {
    it('does not throw when a legend has non-array data (reproduces the reported crash path)', () => {
        const tree = createNode('victorychart', {}, [createNode('victorybar', {data: '[{x: 1, y: 2}]'}), createNode('victorylegend', {data: 'oops'})]);
        expect(() => processVictoryChartTree(tree, null, null)).not.toThrow();
    });

    it('does not throw when a series has non-array data', () => {
        const tree = createNode('victorychart', {}, [createNode('victorybar', {data: '{}'})]);
        expect(() => processVictoryChartTree(tree, null, null)).not.toThrow();
    });

    it('does not throw when a pie has non-array data', () => {
        const tree = createNode('victorychart', {}, [createNode('victorypie', {data: 'oops'})]);
        expect(() => processVictoryChartTree(tree, null, null)).not.toThrow();
    });

    it('does not throw when an axis has non-array tickvalues', () => {
        const tree = createNode('victorychart', {}, [createNode('victorybar', {data: '[{x: 1, y: 2}]'}), createNode('victoryaxis', {dependentaxis: 'true', tickvalues: 'oops'})]);
        expect(() => processVictoryChartTree(tree, null, null)).not.toThrow();
    });

    it('parses the exact Concierge horizontal bar chart payload with full category tooltip labels', () => {
        // Given the exact horizontal grouped chart Concierge sends, including its truncated axis tick labels
        const categories = ['admin+testu@abdelhafidh.com', 'admin+testa@abdelhafidh.com', 'Saa Ge'];
        const categoryAxis = createNode('victoryaxis', {
            tickvalues: '[0,1,2]',
            tickformat: '["admin+testu@abd…","admin+testa@abd…","Saa Ge"]',
            style: "{axis: {stroke: 'transparent'}, ticks: {stroke: 'transparent'}, grid: {stroke: 'transparent'}, tickLabels: {fill: '#76847E', fontSize: 11, fontWeight: 500, fontFamily: 'Expensify Neue', padding: 8}}",
        });
        const valueAxis = createNode('victoryaxis', {
            dependentaxis: '',
            tickvalues: '[0,10000,20000,30000,40000]',
            tickformat: '["$0","$10,000","$20,000","$30,000","$40,000"]',
            style: "{axis: {stroke: 'transparent'}, ticks: {stroke: 'transparent'}, grid: {stroke: '#E6E1DA', strokeWidth: 1}, tickLabels: {fill: '#76847E', fontSize: 11, fontWeight: 500, fontFamily: 'Expensify Neue', padding: 8}}",
        });
        const bar = createNode('victorybar', {
            barwidth: '16',
            cornerradius: '{top: 8, bottom: 0}',
            style: "{data: {fill: '#03D47C'}}",
            data: '[{"x":0,"y":12},{"x":1,"y":80},{"x":2,"y":25920}]',
        });
        const group = createNode('victorygroup', {horizontal: '', offset: '18'}, [bar]);
        const tree = createNode(
            'victorychart',
            {
                horizontal: '',
                domain: '{y: [0, 40000]}',
                domainpadding: '{x: 44, y: 16}',
                height: '464',
                width: '680',
                padding: '{top: 92, bottom: 84, left: 150, right: 32}',
                style: "{parent: {backgroundColor: '#F8F4F0', borderRadius: 16, width: '100%', maxWidth: 680}}",
                categories: '{"x":["admin+testu@abdelhafidh.com","admin+testa@abdelhafidh.com","Saa Ge"]}',
            },
            [categoryAxis, valueAxis, group],
        );

        // When the chart tree is parsed
        const result = processVictoryChartTree(tree, null, null);

        // Then the truncated axis label is preserved for display while metadata carries the full category label
        expect(result.isHorizontal).toBe(true);
        expect(result.categories).toEqual(categories);
        expect(result.yAxis?.at(0)?.formatYLabel?.(0)).toBe('admin+testu@abd…');
        const seriesKey = 'y0-2-0';
        expect(result.yKeys).toEqual([seriesKey]);
        const rowZeroKey = '0';
        const rowOneKey = '1';
        const rowTwoKey = '2';
        const numberZeroKey = 'number:0';
        const numberOneKey = 'number:1';
        const numberTwoKey = 'number:2';
        expect(result.data).toEqual({
            [rowZeroKey]: {x: 0, [seriesKey]: 12},
            [rowOneKey]: {x: 1, [seriesKey]: 80},
            [rowTwoKey]: {x: 2, [seriesKey]: 25920},
        });
        expect(result.pointMetadata).toEqual({
            [seriesKey]: {
                [numberZeroKey]: {label: categories[0]},
                [numberOneKey]: {label: categories[1]},
                [numberTwoKey]: {label: categories[2]},
            },
        });
    });
});
