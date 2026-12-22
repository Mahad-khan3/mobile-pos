import { useEffect, useState } from "react";
import api from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function SettingsPage() {
  const { admin, setAdmin } = useAuth();
  const isAdmin = !!admin && (admin.role || "admin") === "admin";
  const [profile, setProfile] = useState({ name: admin?.name || "", email: admin?.email || "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [shop, setShop] = useState({ shopName: "Mobile Shop POS", logoUrl: "", contactNumber: "", address: "" });
  const [savingShop, setSavingShop] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/settings"); setShop({ shopName: data.shopName || "Mobile Shop POS", logoUrl: data.logoUrl || "", contactNumber: data.contactNumber || "", address: data.address || "" }); } catch {}
    })();
  }, []);

  async function onLogoFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(""); setMsg(""); setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const { data } = await api.post("/uploads/image", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setShop((s) => ({ ...s, logoUrl: data.url || "" }));
      setMsg("Logo uploaded. Click Save Shop Information to apply on receipts.");
    } catch (e2) { setErr(e2.message); } finally { setUploadingLogo(false); e.target.value = ""; }
  }

  async function saveShop(e) {
    e.preventDefault(); setErr(""); setMsg(""); setSavingShop(true);
    try { const { data } = await api.put("/settings", shop); setShop({ shopName: data.shopName || "", logoUrl: data.logoUrl || "", contactNumber: data.contactNumber || "", address: data.address || "" }); setMsg("Shop information updated. This will show on receipts/slips."); }
    catch (e2) { setErr(e2.message); } finally { setSavingShop(false); }
  }

  async function saveProfile(e) {
    e.preventDefault(); setErr(""); setMsg(""); setSavingProfile(true);
    try { const { data } = await api.put("/auth/profile", profile); setAdmin(data.admin); setMsg("Profile updated."); }
    catch (e2) { setErr(e2.message); } finally { setSavingProfile(false); }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="muted mt-1">Manage shop receipt details and admin profile.</p>
      </div>
      {err && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      {isAdmin && <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-1">Shop / Receipt Information</h2>
        <p className="text-sm text-slate-500 mb-4">Shop name, logo, and contact number will show on printed/downloaded invoice receipts/slips.</p>
        <form onSubmit={saveShop} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label className="label">Shop Name (shown on receipt)</label><input className="input" value={shop.shopName || ""} onChange={(e)=>setShop({...shop,shopName:e.target.value})} required /></div>
          <div><label className="label">Contact Number (shown on receipt)</label><input className="input" value={shop.contactNumber || ""} onChange={(e)=>setShop({...shop,contactNumber:e.target.value})} placeholder="03xx-xxxxxxx" /></div>
          <div className="md:col-span-2">
            <label className="label">Shop Logo (shown on receipt)</label>
            <div className="flex flex-wrap items-center gap-3">
              {shop.logoUrl ? <img src={shop.logoUrl} alt="Shop logo" className="h-16 w-16 object-contain rounded border border-slate-200 bg-white" /> : <div className="h-16 w-16 rounded border border-dashed border-slate-300 grid place-items-center text-xs text-slate-400">No logo</div>}
              <div className="space-y-2">
                <input type="file" accept="image/*" className="block text-sm" onChange={onLogoFile} disabled={uploadingLogo} />
                <input className="input" value={shop.logoUrl || ""} onChange={(e)=>setShop({...shop,logoUrl:e.target.value})} placeholder="Logo URL (or upload image)" />
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">{uploadingLogo ? "Uploading logo..." : "Upload logo or paste image URL. Save after upload."}</p>
          </div>
          <div className="md:col-span-2"><label className="label">Address (shown on receipt)</label><textarea className="input min-h-[70px]" value={shop.address || ""} onChange={(e)=>setShop({...shop,address:e.target.value})} /></div>
          <div className="md:col-span-2 flex justify-end"><button className="btn-primary" disabled={savingShop || uploadingLogo}>{savingShop ? "Saving..." : "Save Shop Information"}</button></div>
        </form>
      </div>}

      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Admin Profile</h2>
        <form onSubmit={saveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div><label className="label">Name</label><input className="input" value={profile.name} onChange={(e)=>setProfile({...profile,name:e.target.value})} required /></div>
          <div><label className="label">Email</label><input className="input" type="email" value={profile.email} onChange={(e)=>setProfile({...profile,email:e.target.value})} required /></div>
          <div className="md:col-span-2 flex justify-end"><button className="btn-primary" disabled={savingProfile}>{savingProfile ? "Saving..." : "Save Profile"}</button></div>
        </form>
      </div>
    </div>
  );
}
