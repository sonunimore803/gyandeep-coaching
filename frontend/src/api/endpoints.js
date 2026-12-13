import { apiClient } from "./client";

export const authApi = {
  login: (payload) => apiClient.post("/auth/login", payload).then((r) => r.data),
  logout: (refreshToken) =>
    apiClient.post("/auth/logout", { refresh_token: refreshToken }).then((r) => r.data),
  me: () => apiClient.get("/auth/me").then((r) => r.data),
  updateProfile: (payload) => apiClient.patch("/auth/profile", payload).then((r) => r.data),
  changePassword: (payload) =>
    apiClient.post("/auth/change-password", payload).then((r) => r.data),
};

export const teachersApi = {
  list: () => apiClient.get("/teachers").then((r) => r.data),
  create: (payload) => apiClient.post("/teachers", payload).then((r) => r.data),
  update: (id, payload) => apiClient.patch(`/teachers/${id}`, payload).then((r) => r.data),
  remove: (id) => apiClient.delete(`/teachers/${id}`).then((r) => r.data),
  getClassMap: () => apiClient.get("/teachers/class-map").then((r) => r.data),
  saveClassMap: (assignments) =>
    apiClient.put("/teachers/class-map", { assignments }).then((r) => r.data),
};

export const studentsApi = {
  publicRegister: (formData) =>
    apiClient
      .post("/students/register", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  me: () => apiClient.get("/students/me").then((r) => r.data),
  list: (params) => apiClient.get("/students", { params }).then((r) => r.data),
  create: (formData) =>
    apiClient
      .post("/students", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  getById: (id) => apiClient.get(`/students/${id}`).then((r) => r.data),
  update: (id, payload) => apiClient.patch(`/students/${id}`, payload).then((r) => r.data),
  uploadMyPhoto: (file) => { const fd = new FormData(); fd.append("photo", file); return apiClient.post("/students/me/photo", fd).then((r) => r.data); },
  uploadPhoto: (id, file) => {
    const fd = new FormData();
    fd.append("photo", file);
    return apiClient
      .post(`/students/${id}/photo`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },
  setApproval: (id, payload) =>
    apiClient.patch(`/students/${id}/approval`, payload).then((r) => r.data),
  setStatus: (id, is_active) =>
    apiClient.patch(`/students/${id}/status`, { is_active }).then((r) => r.data),
};

export const feesApi = {
  listStudents: (params) => apiClient.get("/fees/students", { params }).then((r) => r.data),
  listDefaulters: (params) => apiClient.get("/fees/defaulters", { params }).then((r) => r.data),
  me: () => apiClient.get("/fees/me").then((r) => r.data),
  getLedger: (studentId) => apiClient.get(`/fees/student/${studentId}`).then((r) => r.data),
  savePlan: (studentId, payload) =>
    apiClient.put(`/fees/student/${studentId}/plan`, payload).then((r) => r.data),
  recordPayment: (studentId, payload) =>
    apiClient.post(`/fees/student/${studentId}/payments`, payload).then((r) => r.data),
  fetchReceiptBlob: (paymentId) =>
    apiClient
      .get(`/fees/payments/${paymentId}/receipt`, { responseType: "blob" })
      .then((r) => r.data),
};

export const whatsappApi = {
  status: () => apiClient.get("/whatsapp/status").then((r) => r.data),
  listTemplates: () => apiClient.get("/whatsapp/templates").then((r) => r.data),
  updateTemplate: (key, payload) =>
    apiClient.put(`/whatsapp/templates/${key}`, payload).then((r) => r.data),
  generateLink: (payload) =>
    apiClient.post("/whatsapp/generate-link", payload).then((r) => r.data),
  sendBulk: (payload) => apiClient.post("/whatsapp/send-bulk", payload).then((r) => r.data),
  logs: (params) => apiClient.get("/whatsapp/logs", { params }).then((r) => r.data),
};

export const notesApi = {
  list: (params) => apiClient.get("/notes", { params }).then((r) => r.data),
  upload: (formData) =>
    apiClient
      .post("/notes", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  fetchFileBlob: (noteId, download = false) =>
    apiClient
      .get(`/notes/${noteId}/download`, {
        params: { download },
        responseType: "blob",
      })
      .then((r) => r.data),
  remove: (noteId) => apiClient.delete(`/notes/${noteId}`).then((r) => r.data),
};

export const testsApi = {
  list: (params) => apiClient.get("/tests", { params }).then((r) => r.data),
  create: (payload) => apiClient.post("/tests", payload).then((r) => r.data),
  update: (id, payload) => apiClient.patch(`/tests/${id}`, payload).then((r) => r.data),
  remove: (id) => apiClient.delete(`/tests/${id}`).then((r) => r.data),
  results: (id) => apiClient.get(`/tests/${id}/results`).then((r) => r.data),
  saveOfflineMarks: (id, entries) =>
    apiClient.post(`/tests/${id}/offline-marks`, { entries }).then((r) => r.data),
  sendMarksWhatsApp: (id, payload) =>
    apiClient.post(`/tests/${id}/send-marks-whatsapp`, payload).then((r) => r.data),
  myTests: () => apiClient.get("/tests/my").then((r) => r.data),
  myResults: () => apiClient.get("/tests/my-results").then((r) => r.data),
  myReportCard: () => apiClient.get("/tests/my-report-card").then((r) => r.data),
  studentReportCard: (studentId) =>
    apiClient.get(`/tests/student/${studentId}/report-card`).then((r) => r.data),
  start: (id) => apiClient.post(`/tests/${id}/start`).then((r) => r.data),
  submit: (id, payload) => apiClient.post(`/tests/${id}/submit`, payload).then((r) => r.data),
};

export const doubtsApi = {
  list: (params) => apiClient.get("/doubts", { params }).then((r) => r.data),
  ask: (payload) => apiClient.post("/doubts", payload).then((r) => r.data),
  answer: (id, answer_text) =>
    apiClient.patch(`/doubts/${id}/answer`, { answer_text }).then((r) => r.data),
};

export const announcementsApi = {
  list: (params) => apiClient.get("/announcements", { params }).then((r) => r.data),
  create: (payload) => apiClient.post("/announcements", payload).then((r) => r.data),
  remove: (id) => apiClient.delete(`/announcements/${id}`).then((r) => r.data),
};

export const dashboardApi = {
  summary: () => apiClient.get("/dashboard/summary").then((r) => r.data),
};

export const settingsApi = {
  getPublic: () => apiClient.get("/settings/public").then((r) => r.data),
  update: (payload) => apiClient.put("/settings", payload).then((r) => r.data),
};
