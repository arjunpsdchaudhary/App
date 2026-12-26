import getVictoryBarTooltipData from '@components/HTMLEngineProvider/HTMLRenderers/VictoryChartRenderer/utils/getVictoryBarTooltipData';

import {format} from '@libs/NumberFormatUtils';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';

const numberFormat = (value: number, options?: Intl.NumberFormatOptions) => format(CONST.LOCALES.EN, value, options);

describe('getVictoryBarTooltipData', () => {
    beforeAll(() => {
        IntlStore.load(CONST.LOCALES.EN);
    });

    it('formats missing-currency values as localized plain numbers and keeps the percentage', () => {
        // Given a horizontal chart point with no currency metadata
        const activePoint = {label: 'Saa Ge', value: 25920};

        // When the tooltip data is computed
        const result = getVictoryBarTooltipData(activePoint, [12, 80, 25920], numberFormat);

        // Then the amount uses plain localized digits and the percentage is still populated
        expect(result).toEqual({
            label: 'Saa Ge',
            amount: '25,920',
            percentage: '100%',
        });
    });

    it('keeps fractional precision for missing-currency values', () => {
        // Given a missing-currency point with a fractional value
        const activePoint = {label: 'Hours', value: 12.5};

        // When the tooltip data is computed
        const result = getVictoryBarTooltipData(activePoint, [12.5, 37.5], numberFormat);

        // Then the localized number keeps two fraction digits and the percentage is preserved
        expect(result).toEqual({
            label: 'Hours',
            amount: '12.50',
            percentage: '25%',
        });
    });

    it('preserves currency formatting when currency metadata is present', () => {
        // Given a point whose metadata carries a non-USD currency
        const activePoint = {label: 'Spend', value: 50, currency: 'EUR'};
        const currencyNumberFormat = jest.fn(numberFormat);

        // When the tooltip data is computed
        const result = getVictoryBarTooltipData(activePoint, [50, 150], currencyNumberFormat);

        // Then the formatter receives a currency style with that currency rather than a USD fallback
        expect(currencyNumberFormat).toHaveBeenCalledWith(50, {
            style: 'currency',
            currency: 'EUR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        });
        expect(result).toEqual({
            label: 'Spend',
            amount: '€50',
            percentage: '25%',
        });
    });

    it('does not pass a currency style when currency metadata is missing', () => {
        // Given a point with no currency metadata
        const activePoint = {label: 'Count', value: 50};
        const plainNumberFormat = jest.fn(numberFormat);

        // When the tooltip data is computed
        getVictoryBarTooltipData(activePoint, [50], plainNumberFormat);

        // Then the formatter is called without assuming USD
        expect(plainNumberFormat).toHaveBeenCalledWith(50, {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        });
    });

    it('returns undefined for an inactive point', () => {
        // Given no active point
        // When the tooltip data is computed
        const result = getVictoryBarTooltipData(undefined, [50], numberFormat);

        // Then no tooltip data is returned
        expect(result).toBeUndefined();
    });
});
