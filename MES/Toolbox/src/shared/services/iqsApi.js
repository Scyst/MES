import { apiGet, apiPost } from './apiClient';

const BASE = import.meta.env.BASE_URL || '/iot-toolbox/sandbox-b9/Toolbox/';
const IQS_TALLY_ENDPOINT = `${BASE}api/iqs/iqsTallyApi.php`;

export const iqsApi = {
  bootstrap: (line = 'ASSEMBLY', includeInactive = false) =>
    apiGet(IQS_TALLY_ENDPOINT, {
      action: 'bootstrap',
      line,
      include_inactive: includeInactive ? 1 : 0,
    }),

  getSheet: ({ line = 'ASSEMBLY', date, shift = 'DAY', sheetNo = 1 }) =>
    apiGet(IQS_TALLY_ENDPOINT, {
      action: 'get_sheet',
      line,
      date,
      shift,
      sheet_no: sheetNo,
    }),

  saveSheet: (payload) =>
    apiPost(IQS_TALLY_ENDPOINT, {
      action: 'save_sheet',
      ...payload,
    }),

  resetSheet: ({ line = 'ASSEMBLY', date, shift = 'DAY', sheetNo = 1 }) =>
    apiPost(IQS_TALLY_ENDPOINT, {
      action: 'reset_sheet',
      line,
      date,
      shift,
      sheet_no: sheetNo,
    }),

  getDaySheets: ({ line = 'ASSEMBLY', date }) =>
    apiGet(IQS_TALLY_ENDPOINT, {
      action: 'get_day_sheets',
      line,
      date,
    }),

  getStats: ({ line = 'ASSEMBLY', from = '', to = '', shift = 'ALL', model = '' } = {}) =>
    apiGet(IQS_TALLY_ENDPOINT, {
      action: 'get_stats',
      line,
      from,
      to,
      shift,
      model,
    }),

  getExportDetail: ({ line = 'ASSEMBLY', from = '', to = '', shift = 'ALL', model = '' } = {}) =>
    apiGet(IQS_TALLY_ENDPOINT, {
      action: 'get_export_detail',
      line,
      from,
      to,
      shift,
      model,
    }),

  saveDefectCode: (payload) =>
    apiPost(IQS_TALLY_ENDPOINT, {
      action: 'save_defect_code',
      ...payload,
    }),
};
