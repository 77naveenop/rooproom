import { useQuery } from '@tanstack/react-query';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle2, Sparkles, Upload } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, formatINR } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export function CustomisePage() {
  const [params] = useSearchParams();
  const initialTab = params.get('mode') === 'request' ? 'request' : 'standard';
  const [mode, setMode] = useState<'standard' | 'request'>(initialTab);
  const { addToCart } = useCart();
  const { user } = useAuth();

  const { data: options } = useQuery<{
    baseItems: Array<{ id: string; name: string; basePrice: number; productId: string | null }>;
    fabrics: Array<{ id: string; name: string; addonPrice: number }>;
    colours: Array<{ name: string; hex: string }>;
    embellishments: Array<{ id: string; name: string; addonPrice: number }>;
  }>({
    queryKey: ['customisation-options'],
    queryFn: () => apiFetch('/customisations/options'),
  });

  const [baseId, setBaseId] = useState('scrunchie-satin');
  const [fabricId, setFabricId] = useState('mulberry-satin');
  const [colourName, setColourName] = useState('Dusty Rose');
  const [embId, setEmbId] = useState('none');
  const [monogram, setMonogram] = useState('');
  const [stdAdded, setStdAdded] = useState(false);

  // Flow 2 Custom Request state
  const [form, setForm] = useState({
    customerName: user?.name || '',
    email: user?.email || '',
    mobile: user?.phone || '',
    productType: 'Wedding / Festive Accessory Set',
    preferredColour: 'Dusty Rose & Champagne Gold',
    fabricPreference: 'Banarasi Brocade / Raw Silk',
    designPreference: 'Matching padded hair band + 2 pearl pins + gift box',
    quantity: '1',
    occasion: 'Sangeet / Bridesmaid Gift',
    budgetRange: '₹1,200 – ₹2,500',
    notes: '',
  });
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdReq, setCreatedReq] = useState<any>(null);
  const [reqErr, setReqErr] = useState<string | null>(null);

  const selectedBase = options?.baseItems.find((b) => b.id === baseId) || options?.baseItems[0];
  const selectedFabric = options?.fabrics.find((f) => f.id === fabricId) || options?.fabrics[0];
  const selectedEmb = options?.embellishments.find((e) => e.id === embId) || options?.embellishments[0];

  const addonPrice = (selectedFabric?.addonPrice || 0) + (selectedEmb?.addonPrice || 0);
  const totalCustomPrice = (selectedBase?.basePrice || 229) + addonPrice;

  const handleAddStandard = async () => {
    if (!selectedBase?.productId) return;
    await addToCart({
      productId: selectedBase.productId,
      quantity: 1,
      customisation: {
        type: 'STANDARD_CUSTOM',
        baseName: selectedBase.name,
        fabric: selectedFabric?.name,
        colour: colourName,
        embellishment: selectedEmb?.name,
        monogram: monogram.trim() || undefined,
        addonPrice,
      },
    });
    setStdAdded(true);
    setTimeout(() => setStdAdded(false), 3000);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setReqErr(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (files) {
        Array.from(files).forEach((f) => fd.append('attachments', f));
      }
      const res = await apiFetch<{ customRequest: any }>('/customisations/requests', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      setCreatedReq(res.customRequest);
    } catch (err: any) {
      setReqErr(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-sand/50 px-4 py-1 text-xs uppercase tracking-[0.2em] text-terracotta">
          <Sparkles className="h-3.5 w-3.5 text-gold" /> Bespoke Studio
        </span>
        <h1 className="mt-3 font-serif text-4xl font-medium text-espresso sm:text-5xl">
          Create Your Own with ROOPROOM
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-espresso/75 sm:text-base">
          Choose instant predefined customisations for everyday pieces, or send us your outfit swatch & inspiration for custom bridal, festive, and bulk gift quotations.
        </p>

        <div className="mt-8 inline-flex rounded-full border border-espresso/15 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setMode('standard')}
            className={`rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              mode === 'standard' ? 'bg-espresso text-ivory' : 'text-espresso/70 hover:text-espresso'
            }`}
          >
            Flow 1: Standard Customiser
          </button>
          <button
            type="button"
            onClick={() => setMode('request')}
            className={`rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-wider transition ${
              mode === 'request' ? 'bg-espresso text-ivory' : 'text-espresso/70 hover:text-espresso'
            }`}
          >
            Flow 2: Bespoke Quote Request
          </button>
        </div>
      </div>

      {mode === 'standard' ? (
        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 rounded-3xl border border-espresso/10 bg-white/85 p-6 shadow-card lg:col-span-7 sm:p-8">
            <div>
              <h3 className="font-serif text-2xl">1. Select Base Style</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {options?.baseItems.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBaseId(b.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      baseId === b.id ? 'border-espresso bg-sand/60' : 'border-espresso/15 hover:border-terracotta'
                    }`}
                  >
                    <p className="font-medium text-sm">{b.name}</p>
                    <p className="mt-1 text-xs text-terracotta">{formatINR(b.basePrice)}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-serif text-2xl">2. Choose Fabric</h3>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {options?.fabrics.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFabricId(f.id)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
                      fabricId === f.id ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15 bg-white'
                    }`}
                  >
                    <span>{f.name}</span>
                    <span className="text-xs opacity-80">{f.addonPrice === 0 ? 'Included' : `+${formatINR(f.addonPrice)}`}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-serif text-2xl">3. Pick Signature Palette Shade</h3>
              <div className="mt-3 flex flex-wrap gap-3">
                {options?.colours.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setColourName(c.name)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium ${
                      colourName === c.name ? 'border-espresso bg-sand' : 'border-espresso/20 bg-white'
                    }`}
                  >
                    <span className="h-4 w-4 rounded-full border border-espresso/20" style={{ backgroundColor: c.hex }} />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-serif text-2xl">4. Finishing & Gift Detail</h3>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {options?.embellishments.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setEmbId(e.id)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
                      embId === e.id ? 'border-espresso bg-espresso text-ivory' : 'border-espresso/15 bg-white'
                    }`}
                  >
                    <span>{e.name}</span>
                    <span className="text-xs opacity-80">{e.addonPrice === 0 ? 'Included' : `+${formatINR(e.addonPrice)}`}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-espresso/75">
                Optional Gift Initials / Note (max 24 chars)
              </label>
              <input
                type="text"
                maxLength={24}
                value={monogram}
                onChange={(e) => setMonogram(e.target.value)}
                placeholder="e.g. For Rhea ♥"
                className="input-boutique mt-2"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-3xl border border-espresso/10 bg-sand/55 p-7">
              <p className="text-xs uppercase tracking-[0.18em] text-terracotta">Live Custom Preview</p>
              <h3 className="mt-2 font-serif text-3xl font-medium">{selectedBase?.name}</h3>
              <dl className="mt-5 space-y-3 border-t border-espresso/10 pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-espresso/70">Fabric</dt>
                  <dd className="font-medium">{selectedFabric?.name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-espresso/70">Colour</dt>
                  <dd className="font-medium">{colourName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-espresso/70">Finishing</dt>
                  <dd className="font-medium">{selectedEmb?.name}</dd>
                </div>
                {monogram ? (
                  <div className="flex justify-between">
                    <dt className="text-espresso/70">Note / Initials</dt>
                    <dd className="font-medium">{monogram}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="mt-6 flex items-baseline justify-between border-t border-espresso/10 pt-4">
                <span className="text-sm font-medium">Customised Total</span>
                <span className="text-2xl font-semibold text-espresso">{formatINR(totalCustomPrice)}</span>
              </div>
              <button
                type="button"
                disabled={!selectedBase?.productId}
                onClick={handleAddStandard}
                className="btn-primary mt-6 w-full"
              >
                Add Personalised Piece to Bag
              </button>
              {stdAdded ? (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-terracotta">
                  <CheckCircle2 className="h-4 w-4" /> Added to your shopping bag!
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-10 mx-auto max-w-3xl rounded-3xl border border-espresso/10 bg-white/90 p-7 shadow-card sm:p-10">
          {createdReq ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-terracotta" />
              <h2 className="mt-4 font-serif text-3xl font-medium">Request Submitted: {createdReq.requestNumber}</h2>
              <p className="mt-2 text-sm text-espresso/75">
                Our studio team will review your reference and send a tailored quotation within 24–48 hours.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link to="/account" className="btn-primary">Track in My Account</Link>
                <button type="button" onClick={() => setCreatedReq(null)} className="btn-secondary">
                  Submit Another Request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitRequest} className="space-y-4">
              <h2 className="font-serif text-3xl font-medium">Request a Bespoke Quotation</h2>
              <p className="text-sm text-espresso/70">
                Workflow: Submitted → Under Review → Quotation Sent → Approved → Paid → In Production → Dispatched.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium">Your Name *</label>
                  <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Email Address *</label>
                  <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Mobile Number *</label>
                  <input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Product Type *</label>
                  <input required value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Preferred Colour *</label>
                  <input required value={form.preferredColour} onChange={(e) => setForm({ ...form, preferredColour: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Fabric / Material Preference *</label>
                  <input required value={form.fabricPreference} onChange={(e) => setForm({ ...form, fabricPreference: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Quantity *</label>
                  <input required type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Occasion</label>
                  <input value={form.occasion} onChange={(e) => setForm({ ...form, occasion: e.target.value })} className="input-boutique mt-1" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium">Design Preference *</label>
                  <input required value={form.designPreference} onChange={(e) => setForm({ ...form, designPreference: e.target.value })} className="input-boutique mt-1" />
                </div>
                <div>
                  <label className="text-xs font-medium">Budget Range</label>
                  <input value={form.budgetRange} onChange={(e) => setForm({ ...form, budgetRange: e.target.value })} className="input-boutique mt-1" />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium">Reference Image / Outfit Swatch (Optional, max 3 files)</label>
                <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-espresso/30 bg-sand/30 p-4 text-xs text-espresso/75 hover:border-terracotta">
                  <Upload className="h-4 w-4 text-terracotta" />
                  <span>{files && files.length > 0 ? `${files.length} file(s) selected` : 'Upload outfit photo or inspiration (JPEG/PNG/PDF)'}</span>
                  <input type="file" multiple accept="image/*,.pdf" onChange={(e) => setFiles(e.target.files)} className="hidden" />
                </label>
              </div>

              <div>
                <label className="text-xs font-medium">Additional Notes</label>
                <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="input-boutique mt-1" placeholder="Share event dates, gift box notes, or custom sizing details..." />
              </div>

              {reqErr ? <p className="text-sm text-red-700">{reqErr}</p> : null}

              <button type="submit" disabled={submitting} className="btn-primary w-full">
                {submitting ? 'Submitting Request...' : 'Submit Customisation Request'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
