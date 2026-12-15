import axios from 'axios';

const API_URL = () => `${import.meta.env.BASE_URL}api/ai/lineBalancingApi.php`;

function unwrap(res) {
  const body = res?.data;
  if (!body?.success) {
    throw new Error(body?.message || 'การเรียกใช้งาน AI Line Balancing ล้มเหลว');
  }
  return body.data;
}

export const aiLineBalancingApi = {
  getSnapshot: async (date) => {
    const res = await axios.get(API_URL(), {
      params: { action: 'snapshot', ...(date ? { date } : {}) },
      withCredentials: true,
    });
    return unwrap(res);
  },

  optimize: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=optimize`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return unwrap(res);
  },

  approveHitl: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=approve_hitl`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return unwrap(res);
  },

  generateBrief: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=llm_brief`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return unwrap(res);
  },

  askCopilot: async (payload) => {
    const res = await axios.post(`${API_URL()}?action=llm_ask`, payload, {
      headers: { 'Content-Type': 'application/json' },
      withCredentials: true,
    });
    return unwrap(res);
  },
};
