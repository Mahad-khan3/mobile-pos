import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { Camera, ScanLine, X, AlertCircle, CheckCircle2 } from "lucide-react";
import api, { uploadImage } from "../services/api.js";

const PHONE_TYPES = ["iPhone", "Android"];
const ANDROID_BRANDS = ["Samsung","Google Pixel","Motorola","Infinix","Huawei","Realme","Oppo","Vivo","Xiaomi","Tecno","OnePlus","Nokia","Itel","Other"];
const DEVICE_TYPES = ["Box Pack", "New Kit", "Used", "Refurbished"];
const PURCHASE_SOURCES = ["Supplier Purchase", "Walk-in Customer Purchase"];
const DISPLAY_PANEL_OPTIONS = ["Original", "Changed / Replaced", "New Panel", "Broken", "Display Dots"];
const PANEL_OPTIONS = ["Original", "Changed"];
const OVERALL_10 = ["10/10","9/10","8/10","7/10","6/10","5/10","4/10","3/10","2/10","1/10"];
const BACK_GLASS_OPTIONS = ["Original", "Replaced / New", "Broken", "Good", "Scratched"];
const IPHONE_MODELS = ["iPhone X","iPhone XR","iPhone XS","iPhone XS Max","iPhone 11","iPhone 11 Pro","iPhone 11 Pro Max","iPhone 12","iPhone 12 mini","iPhone 12 Pro","iPhone 12 Pro Max","iPhone 13","iPhone 13 mini","iPhone 13 Pro","iPhone 13 Pro Max","iPhone 14","iPhone 14 Plus","iPhone 14 Pro","iPhone 14 Pro Max","iPhone 15","iPhone 15 Plus","iPhone 15 Pro","iPhone 15 Pro Max","iPhone 16","iPhone 16 Plus","iPhone 16 Pro","iPhone 16 Pro Max","iPhone 17","iPhone 17 Pro","iPhone 17 Pro Max"];

const schema = z.object({
  phoneType: z.enum(["iPhone", "Android"]),
  brand: z.string().min(1, "Brand is required"),
  model: z.string().min(1, "Model is required"),
  modelNumber: z.string().optional().default(""),
  storage: z.string().optional().default(""),
  ram: z.string().optional().default(""),
  color: z.string().optional().default(""),
  category: z.string().min(1, "Device type is required"),
  purchaseSource: z.string().min(1, "Purchase source is required"),
  productImage: z.string().optional().default(""),
  ptaStatus: z.enum(["PTA Approved", "Non-PTA"]),
  imei1: z.string().min(1, "IMEI is required"),
  serialNumber: z.string().optional().default(""),
  barcode: z.string().optional().default(""),
  batteryHealth: z.union([z.string(), z.number()]).optional().default(""),
  batteryCapacityMah: z.union([z.string(), z.number()]).optional().default(""),
  faceIdStatus: z.string().optional().default(""),
  displayCondition: z.string().optional().default(""),
  panelChanged: z.enum(["Original", "Changed", ""]).optional().default(""),
  displayDot: z.enum(["Yes", "No", ""]).optional().default(""),
  overallCondition: z.string().optional().default(""),
  backGlassCondition: z.string().optional().default(""),
  cameraCondition: z.string().optional().default(""),
  speakerCondition: z.string().optional().default(""),
  waterResistance: z.string().optional().default(""),
  purchasePrice: z.coerce.number({ invalid_type_error: "Purchase price is required" }).min(0),
  minimumSellingPrice: z.coerce.number({ invalid_type_error: "Actual selling price is required" }).min(0),
  sellingPrice: z.coerce.number({ invalid_type_error: "Asking price is required" }).min(0),
}).superRefine((v, ctx) => {
  const isIphone = v.phoneType === "iPhone";
  if (isIphone) {
    if (v.batteryHealth === "" || v.batteryHealth == null || Number.isNaN(Number(v.batteryHealth))) ctx.addIssue({ code: "custom", path: ["batteryHealth"], message: "Battery health % is required" });
    else if (Number(v.batteryHealth) > 100 || Number(v.batteryHealth) < 0) ctx.addIssue({ code: "custom", path: ["batteryHealth"], message: "Battery health must be 0-100%" });
    if (!v.faceIdStatus) ctx.addIssue({ code: "custom", path: ["faceIdStatus"], message: "Required" });
  } else {
    if (v.batteryCapacityMah === "" || v.batteryCapacityMah == null || Number.isNaN(Number(v.batteryCapacityMah))) ctx.addIssue({ code: "custom", path: ["batteryCapacityMah"], message: "Battery capacity (mAh) is required" });
  }
  if (!v.displayCondition) ctx.addIssue({ code: "custom", path: ["displayCondition"], message: "Required" });
  if (!v.overallCondition) ctx.addIssue({ code: "custom", path: ["overallCondition"], message: "Required" });
  if (!v.backGlassCondition) ctx.addIssue({ code: "custom", path: ["backGlassCondition"], message: "Required" });
  if (v.minimumSellingPrice > v.sellingPrice) ctx.addIssue({ code: "custom", path: ["minimumSellingPrice"], message: "Must be <= asking price" });
});

const defaults = {
  phoneType: "iPhone", brand: "Apple", model: "", modelNumber: "", storage: "", ram: "", color: "",
  category: "Box Pack", purchaseSource: "Supplier Purchase", productImage: "",
  ptaStatus: "PTA Approved", imei1: "", serialNumber: "", barcode: "",
  batteryHealth: "", batteryCapacityMah: "",
  faceIdStatus: "", displayCondition: "", panelChanged: "", displayDot: "", overallCondition: "", backGlassCondition: "",
  cameraCondition: "", speakerCondition: "", waterResistance: "",
  purchasePrice: "", minimumSellingPrice: "", sellingPrice: ""
};

function normalizeType(v) { return (v === "Google Pixel" || v === "Samsung") ? "Android" : (v === "Android" ? "Android" : "iPhone"); }
function normalizeCategory(v) {
  const s = String(v || "").trim().toLowerCase();
  if (s === "box pack" || s === "new / box packed" || s === "new" || s === "box packed") return "Box Pack";
  if (s === "new kit" || s === "kit") return "New Kit";
  if (s === "used") return "Used";
  if (s === "refurbished") return "Refurbished";
  return "Box Pack";
}
function normalizeSource(v) {
  const s = String(v || "").toLowerCase();
  if (s.includes("walk")) return "Walk-in Customer Purchase";
  return "Supplier Purchase";
}

export default function AddDevicePage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const [serverError, setServerError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanError, setScanError] = useState("");
  const [imeiCheck, setImeiCheck] = useState(null);
  const [modelQuery, setModelQuery] = useState("");
  const videoRef = useRef(null);
  const codeReaderRef = useRef(null);

  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const values = watch();
  const phoneType = values.phoneType;
  const isIphone = phoneType === "iPhone";

  useEffect(() => {
    if (isIphone) { setValue("brand", "Apple"); setValue("ram", ""); setValue("batteryCapacityMah", ""); }
    else { setValue("faceIdStatus", ""); setValue("batteryHealth", ""); setValue("cameraCondition", ""); setValue("speakerCondition", ""); setValue("waterResistance", ""); if (values.brand === "Apple") setValue("brand", "Samsung"); }
  }, [phoneType]);

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await api.get(`/devices/${id}`);
        const pt = normalizeType(data.phoneType || (data.brand === "Apple" ? "iPhone" : "Android"));
        reset({
          ...defaults,
          ...data,
          phoneType: pt,
          brand: pt === "iPhone" ? "Apple" : (data.brand || "Samsung"),
          category: normalizeCategory(data.category),
          purchaseSource: normalizeSource(data.purchaseSource),
          ptaStatus: data.ptaStatus === "Non-PTA" ? "Non-PTA" : "PTA Approved",
          batteryHealth: data.batteryHealth ?? "",
          batteryCapacityMah: data.batteryCapacityMah ?? "",
          faceIdStatus: data.faceIdStatus || data.faceIdTouchId || "",
          panelChanged: (data.panelChanged === "Yes" || data.panelChanged === "Changed") ? "Changed" : (data.panelChanged === "No" || data.panelChanged === "Original") ? "Original" : "",
          displayDot: (String(data.displayCondition || "").toLowerCase().includes("dot") ? "Yes" : ""),
          minimumSellingPrice: data.minimumSellingPrice ?? data.actualSellingPrice ?? "",
          sellingPrice: data.askingPrice ?? data.displayPrice ?? data.sellingPrice ?? "",
          purchasePrice: data.purchasePrice ?? ""
        });
        setModelQuery(data.model || "");
      } catch (e) { setServerError(e.message); }
    })();
  }, [id, isEdit, reset]);

  const filteredModels = useMemo(() => {
    const q = (modelQuery || values.model || "").trim().toLowerCase();
    if (phoneType === "iPhone") return IPHONE_MODELS.filter(m => !q || m.toLowerCase().includes(q)).slice(0, 8);
    return [];
  }, [modelQuery, values.model, phoneType]);

  async function checkImei(value) {
    const imei = (value || "").replace(/\D/g, "");
    if (!imei) { setImeiCheck(null); return; }
    try { const { data } = await api.get("/devices/check-imei", { params: { imei, excludeId: id || "" } }); setImeiCheck(data); } catch {}
  }
  async function handleImage(file) {
    if (!file) return;
    try { const up = await uploadImage(file); setValue("productImage", up.url, { shouldDirty: true }); } catch (e) { setServerError(e.message); }
  }
  async function startScan() {
    setScanError("");
    try {
      const reader = new BrowserMultiFormatReader();
      codeReaderRef.current = reader;
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      const deviceId = devices[devices.length - 1]?.deviceId;
      await reader.decodeFromVideoDevice(deviceId, videoRef.current, (result) => {
        if (result) {
          const text = result.getText();
          const digits = text.replace(/\D/g, "");
          if (digits.length >= 14) { setValue("imei1", digits.slice(0, 15), { shouldDirty: true }); checkImei(digits.slice(0,15)); setNotice(`Scanned IMEI: ${digits.slice(0,15)}`); }
          else { setValue("barcode", text, { shouldDirty: true }); setNotice(`Scanned code: ${text}`); }
          setScanOpen(false); stopScan();
        }
      });
    } catch (e) { setScanError(e.message || "Camera scan failed. Use manual entry."); }
  }
  function stopScan() { try { codeReaderRef.current?.reset(); } catch {} const stream = videoRef.current?.srcObject; if (stream?.getTracks) stream.getTracks().forEach(t => t.stop()); }
  useEffect(() => () => stopScan(), []);
  useEffect(() => { if (scanOpen) startScan(); else stopScan(); }, [scanOpen]);

  async function onSubmit(data) {
    setServerError(""); setNotice(""); setSaving(true);
    try {
      const payload = { ...data };
      payload.askingPrice = Number(data.sellingPrice);
      payload.displayPrice = Number(data.sellingPrice);
      payload.sellingPrice = Number(data.sellingPrice);
      payload.actualSellingPrice = Number(data.minimumSellingPrice);
      payload.minimumSellingPrice = Number(data.minimumSellingPrice);
      payload.panelChanged = data.panelChanged === "Changed" ? "Yes" : data.panelChanged === "Original" ? "No" : "Unknown";
      if (data.displayDot === "Yes" && !String(payload.displayCondition || "").toLowerCase().includes("dot")) {
        payload.displayCondition = payload.displayCondition ? `${payload.displayCondition} / Display Dots` : "Display Dots";
      }
      if (isIphone) {
        payload.brand = "Apple";
        payload.ram = "";
        delete payload.batteryCapacityMah;
        payload.batteryHealth = Number(data.batteryHealth);
        payload.faceIdTouchId = data.faceIdStatus;
      } else {
        delete payload.batteryHealth;
        payload.batteryCapacityMah = Number(data.batteryCapacityMah);
        payload.faceIdStatus = "";
        payload.faceIdTouchId = "";
        payload.touchIdStatus = "";
        payload.waterResistance = "";
      }
      delete payload.displayDot;
      if (payload.serialNumber === "") payload.serialNumber = "";
      if (payload.barcode === "") payload.barcode = "";
      if (isEdit) await api.put(`/devices/${id}`, payload);
      else await api.post("/devices", payload);
      navigate("/devices");
    } catch (e) { setServerError(e.message); }
    finally { setSaving(false); }
  }

  const brandOptions = isIphone ? ["Apple"] : ANDROID_BRANDS;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="page-title">{isEdit ? "Edit Mobile Device" : "Add Mobile"}</h1>
        <p className="muted mt-1">{isIphone ? "iPhone" : "Android"} inventory form. Existing records and sales/invoice tracking remain unchanged.</p>
      </div>

      {serverError && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{serverError}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      {scanOpen && (
        <div className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div><h2 className="font-semibold text-slate-900">IMEI Scanner</h2><p className="text-sm text-slate-500">Scan barcode/IMEI label. Manual entry is also available.</p></div>
            <button type="button" className="btn-secondary !px-3" onClick={() => setScanOpen(false)}><X size={16} /></button>
          </div>
          {scanError && <div className="mb-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{scanError}</div>}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl overflow-hidden bg-slate-900 aspect-video border border-slate-200"><video ref={videoRef} className="w-full h-full object-cover" muted playsInline /></div>
            <div className="space-y-3">
              <p className="text-sm text-slate-600">Hold the IMEI/barcode steady in good light.</p>
              <div className="flex flex-wrap gap-2"><button type="button" className="btn-primary" onClick={startScan}><Camera size={16} /> Start Camera Scan</button><button type="button" className="btn-secondary" onClick={stopScan}>Stop Camera</button></div>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Section title="Device Category" subtitle="Select iPhone or Android to load the relevant form.">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field label="Device Category *">
              <select className="input" {...register("phoneType")}>
                {PHONE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </div>
        </Section>

        <Section title="Basic Information" subtitle="Core device details.">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field label="Brand Name *" error={errors.brand?.message}>
              {isIphone ? <input className="input bg-slate-50" value="Apple" readOnly {...register("brand")} /> : (
                <select className="input" {...register("brand")}>{brandOptions.map((b) => <option key={b} value={b}>{b}</option>)}</select>
              )}
            </Field>
            <Field label="Model *" error={errors.model?.message}>
              <input className="input" list="model-suggestions" {...register("model")} onChange={(e)=>{ register("model").onChange(e); setModelQuery(e.target.value); }} placeholder={isIphone ? "e.g. iPhone 13 Pro" : "Model name"} />
              <datalist id="model-suggestions">{filteredModels.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="Model Number" error={errors.modelNumber?.message}><input className="input" {...register("modelNumber")} placeholder="Model number" /></Field>
            {!isIphone && <Field label="RAM *" error={errors.ram?.message}><input className="input" {...register("ram")} placeholder="e.g. 8GB" /></Field>}
            <Field label="Storage *" error={errors.storage?.message}><input className="input" {...register("storage")} placeholder="e.g. 128GB" /></Field>
            <Field label="Color *" error={errors.color?.message}><input className="input" {...register("color")} placeholder="Color" /></Field>
            <Field label="Device Type *" error={errors.category?.message}>
              <select className="input" {...register("category")}>{DEVICE_TYPES.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            </Field>
            <Field label="Purchase Source *" error={errors.purchaseSource?.message}>
              <select className="input" {...register("purchaseSource")}>{PURCHASE_SOURCES.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            </Field>
            <Field label="Device Image">
              <input className="input" type="file" accept="image/*" onChange={(e)=>handleImage(e.target.files?.[0])} />
            </Field>
            {values.productImage && <div><img src={values.productImage} alt="product" className="h-24 rounded-lg border border-slate-200 object-cover" /></div>}
          </div>
        </Section>

        <Section title="Device Identification" subtitle="Identification details for this exact unit.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="PTA Status *" error={errors.ptaStatus?.message}>
              <select className="input" {...register("ptaStatus")}><option value="PTA Approved">PTA Approved</option><option value="Non-PTA">Non-PTA</option></select>
            </Field>
            <Field label="IMEI Number *" error={errors.imei1?.message}>
              <div className="flex gap-2">
                <input className="input" {...register("imei1")} onBlur={(e)=>checkImei(e.target.value)} placeholder="IMEI number" />
                <button type="button" className="btn-secondary whitespace-nowrap" onClick={()=>setScanOpen(v=>!v)}><ScanLine size={16}/> IMEI Scanner</button>
              </div>
              <ImeiHint check={imeiCheck} />
            </Field>
            <Field label="Serial Number (Optional)" error={errors.serialNumber?.message}><input className="input" {...register("serialNumber")} placeholder="Optional" /></Field>
            <Field label="Barcode (Optional)" error={errors.barcode?.message}><input className="input" {...register("barcode")} placeholder="Optional" /></Field>
          </div>
        </Section>

        {isIphone ? (
          <Section title="iPhone Battery & Condition" subtitle="iPhone-specific battery health and condition fields.">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Battery Health (%) *" error={errors.batteryHealth?.message}>
                <input className="input" type="number" min="0" max="100" step="1" {...register("batteryHealth")} placeholder="e.g. 98 (0-100%)" />
                <p className="mt-1 text-xs text-slate-500">Allowed: 0% to 100% only (e.g. 85%, 98%, 99%, 100%).</p>
              </Field>
              <Field label="Face ID Status *" error={errors.faceIdStatus?.message}>
                <select className="input" {...register("faceIdStatus")}><option value="">Select</option><option>Working</option><option>Failed</option></select>
              </Field>
              <Field label="Display Panel Condition *" error={errors.displayCondition?.message}>
                <select className="input" {...register("displayCondition")}><option value="">Select</option>{DISPLAY_PANEL_OPTIONS.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Panel Original / Changed *" error={errors.panelChanged?.message}>
                <select className="input" {...register("panelChanged")}><option value="">Select</option>{PANEL_OPTIONS.map(o=><option key={o} value={o}>{o}</option>)}</select>
              </Field>
              <Field label="Display Dot" error={errors.displayDot?.message}>
                <select className="input" {...register("displayDot")}><option value="">Select</option><option value="No">No</option><option value="Yes">Yes</option></select>
              </Field>
              <Field label="Overall Condition (out of 10) *" error={errors.overallCondition?.message}>
                <select className="input" {...register("overallCondition")}><option value="">Select</option>{OVERALL_10.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Back Glass Condition *" error={errors.backGlassCondition?.message}>
                <select className="input" {...register("backGlassCondition")}><option value="">Select</option>{BACK_GLASS_OPTIONS.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Camera Condition" error={errors.cameraCondition?.message}>
                <select className="input" {...register("cameraCondition")}><option value="">Select</option><option>Original</option><option>Changed</option><option>Faulty</option><option>Camera Dots / Issue</option></select>
              </Field>
              <Field label="Speaker Condition" error={errors.speakerCondition?.message}>
                <select className="input" {...register("speakerCondition")}><option value="">Select</option><option>Original / Working</option><option>Changed</option><option>Faulty</option></select>
              </Field>
              <Field label="Water Resistance / Seal" error={errors.waterResistance?.message}>
                <select className="input" {...register("waterResistance")}><option value="">Select</option><option>Water Sealed</option><option>Non-Water Sealed</option></select>
              </Field>
            </div>
          </Section>
        ) : (
          <Section title="Android Battery & Condition" subtitle="Android uses battery capacity (mAh), not iPhone % health.">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Battery Capacity (mAh) *" error={errors.batteryCapacityMah?.message}>
                <input className="input" type="number" min="0" step="1" {...register("batteryCapacityMah")} placeholder="e.g. 5000" />
                <p className="mt-1 text-xs text-slate-500">Examples: 4000 mAh, 4500 mAh, 5000 mAh, 6000 mAh.</p>
              </Field>
              <Field label="Display Panel Condition *" error={errors.displayCondition?.message}>
                <select className="input" {...register("displayCondition")}><option value="">Select</option>{DISPLAY_PANEL_OPTIONS.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Panel Original / Changed *" error={errors.panelChanged?.message}>
                <select className="input" {...register("panelChanged")}><option value="">Select</option>{PANEL_OPTIONS.map(o=><option key={o} value={o}>{o}</option>)}</select>
              </Field>
              <Field label="Display Dot" error={errors.displayDot?.message}>
                <select className="input" {...register("displayDot")}><option value="">Select</option><option value="No">No</option><option value="Yes">Yes</option></select>
              </Field>
              <Field label="Overall Condition (out of 10) *" error={errors.overallCondition?.message}>
                <select className="input" {...register("overallCondition")}><option value="">Select</option>{OVERALL_10.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Back Glass Condition *" error={errors.backGlassCondition?.message}>
                <select className="input" {...register("backGlassCondition")}><option value="">Select</option>{BACK_GLASS_OPTIONS.map(o=><option key={o}>{o}</option>)}</select>
              </Field>
            </div>
          </Section>
        )}

        <Section title="Pricing Information" subtitle="Internal pricing details (not shown to customer).">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field label="Purchase Price (My Cost) *" error={errors.purchasePrice?.message}><input className="input" type="number" min="0" step="0.01" {...register("purchasePrice")} placeholder="Rs. 20000" /></Field>
            <Field label="Actual Selling Price (Target) *" error={errors.minimumSellingPrice?.message}><input className="input" type="number" min="0" step="0.01" {...register("minimumSellingPrice")} placeholder="Rs. 20000" /></Field>
            <Field label="Asking Price (Display) *" error={errors.sellingPrice?.message}><input className="input" type="number" min="0" step="0.01" {...register("sellingPrice")} placeholder="Rs. 25000" /></Field>
          </div>
        </Section>

        <div className="flex items-center justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={()=>navigate("/devices")}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving..." : (isEdit ? "Update Mobile" : "Save / Add Mobile")}</button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, subtitle, children }) {
  return (<section className="card p-5"><div className="mb-4"><h2 className="font-semibold text-slate-900">{title}</h2>{subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}</div>{children}</section>);
}
function Field({ label, error, children, className="" }) {
  return (<div className={className}><label className="label">{label}</label>{children}{error && <p className="mt-1 text-xs text-red-600">{error}</p>}</div>);
}
function ImeiHint({ check }) {
  if (!check) return null;
  if (check.exists) return <p className="mt-1 text-xs text-red-600 flex items-center gap-1"><AlertCircle size={12}/> Duplicate IMEI found on {check.device?.brand} {check.device?.model}</p>;
  if (check.valid) return <p className="mt-1 text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 size={12}/> IMEI checksum valid</p>;
  return <p className="mt-1 text-xs text-amber-700 flex items-center gap-1"><AlertCircle size={12}/> IMEI checksum invalid (fix before saving)</p>;
}
