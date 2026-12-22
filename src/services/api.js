import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const message = err?.response?.data?.message || err.message || "Request failed";
    return Promise.reject(new Error(message));
  }
);

export default api;

export async function uploadImage(file) {
  const form = new FormData();
  form.append("image", file);
  const { data } = await api.post("/uploads/image", form, { headers: { "Content-Type": "multipart/form-data" } });
  return data;
}
