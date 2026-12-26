import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, Image as ImageIcon, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch, formatINR } from '../../lib/api';
import { uploadAdminImage, uploadAdminImages } from '../../lib/imageUpload';

export function AdminProductsPage() {
  const queryClient = useQueryClient();
  const { data, refetch } = useQuery<{ products: any[] }>({
    queryKey: ['admin-products'],
    queryFn: () => apiFetch('/admin/products'),
  });
  const { data: catData } = useQuery<{ categories: any[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/admin/categories'),
  });

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>('ALL');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    slug: '',
    shortDescription: '',
    description: '',
    materialCare: '',
    brand: '',
    style: '',
    highlightsText: '',
    categoryName: '',
    baseCostPrice: '100',
    sellingPrice: '299',
    compareAtPrice: '399',
    weightGrams: '45',
    initialStock: '25',
    imageUrls: [] as string[],
    isFeatured: false,
    isNewArrival: true,
    isBestSeller: false,
  });

  const openCreate = () => {
    setEditing(null);
    setUploadError(null);
    setFormError(null);
    setUrlDraft('');
    setForm({
      sku: `RR-NEW-${Math.floor(100 + Math.random() * 899)}`,
      name: '',
      slug: '',
      shortDescription: '',
      description: '',
      materialCare: '',
      brand: 'RoopRoom',
      style: '',
      highlightsText: '',
      categoryName: '',
      baseCostPrice: '100',
      sellingPrice: '299',
      compareAtPrice: '399',
      weightGrams: '45',
      initialStock: '10',
      imageUrls: [],
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
    });
    setShowForm(true);
  };

  const openEdit = (p: any) => {
    const currentStock = (p.inventory || []).reduce((s: number, i: any) => s + (i.availableQty || 0), 0);
    setEditing(p);
    setUploadError(null);
    setFormError(null);
    setUrlDraft('');
    setForm({
      sku: p.sku,
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription || '',
      description: p.description,
      materialCare: p.materialCare || '',
      brand: p.brand || '',
      style: p.style || '',
      highlightsText: Array.isArray(p.highlights) ? p.highlights.join('\n') : '',
      categoryName: p.category?.name || '',
      baseCostPrice: String(p.baseCostPrice),
      sellingPrice: String(p.sellingPrice),
      compareAtPrice: String(p.compareAtPrice || ''),
      weightGrams: String(p.weightGrams || 45),
      initialStock: String(currentStock),
      imageUrls: (p.images || []).map((img: any) => img.url).filter(Boolean),
      isFeatured: Boolean(p.isFeatured),
      isNewArrival: p.isNewArrival,
      isBestSeller: p.isBestSeller,
    });
    setShowForm(true);
  };

  const appendUniqueUrls = (incoming: string[]) => {
    setForm((prev) => {
      const merged = [...prev.imageUrls];
      for (const raw of incoming) {
        const u = raw.trim();
        if (u && !merged.includes(u) && merged.length < 10) {
          merged.push(u);
        }
      }
      return { ...prev, imageUrls: merged };
    });
  };

  const handlePictureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploadingImage(true);
    try {
      const urls = await uploadAdminImages(files);
      appendUniqueUrls(urls);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not upload photos. Please try again.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    appendUniqueUrls([trimmed]);
    setUrlDraft('');
  };

  const removeImageAt = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
    }));
  };

  const makePrimaryImage = (idx: number) => {
    setForm((prev) => {
      if (idx <= 0 || idx >= prev.imageUrls.length) return prev;
      const picked = prev.imageUrls[idx];
      const next = [picked, ...prev.imageUrls.filter((_, i) => i !== idx)];
      return { ...prev, imageUrls: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const finalImages = [...form.imageUrls];
      if (urlDraft.trim() && !finalImages.includes(urlDraft.trim()) && finalImages.length < 10) {
        finalImages.push(urlDraft.trim());
      }
      const { highlightsText, ...restForm } = form;
      const qtyNum = Math.max(0, Number(form.initialStock || 0));
      const payload = {
        ...restForm,
        stockQty: qtyNum,
        highlights: highlightsText,
        imageUrls: finalImages,
        slug: form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : null,
      };
      if (editing) {
        await apiFetch(`/admin/products/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/admin/products', { method: 'POST', body: JSON.stringify(payload) });
      }
      setShowForm(false);
      setUrlDraft('');
      invalidateProductViews();
      queryClient.invalidateQueries({ queryKey: ['product'] });
    } catch (err: any) {
      setFormError(err?.message || 'Could not save product. Please sign in again if your session expired.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStockAdjust = async (productId: string, delta: number) => {
    setFormError(null);
    try {
      await apiFetch(`/admin/products/${productId}/stock`, {
        method: 'POST',
        body: JSON.stringify({ quantityDelta: delta }),
      });
      invalidateProductViews();
      queryClient.invalidateQueries({ queryKey: ['product'] });
    } catch (err: any) {
      setFormError(err?.message || 'Could not update stock quantity.');
    }
  };

  const invalidateProductViews = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    queryClient.invalidateQueries({ queryKey: ['collections-categories'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['catalogue-home'] });
    queryClient.invalidateQueries({ queryKey: ['shop-products'] });
  };

  const handleArchive = async (id: string) => {
    await apiFetch(`/admin/products/${id}/archive`, { method: 'POST' });
    if (editing?.id === id) setShowForm(false);
    invalidateProductViews();
  };

  const handleDelete = async (p: any) => {
    const confirmed = window.confirm(
      `Delete "${p.name}" permanently from the website? Historical orders will remain intact.`
    );
    if (!confirmed) return;
    await apiFetch(`/admin/products/${p.id}`, { method: 'DELETE' });
    if (editing?.id === p.id) setShowForm(false);
    invalidateProductViews();
  };

  const handleToggleStatus = async (p: any) => {
    const next = p.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE';
    await apiFetch(`/admin/products/${p.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
    invalidateProductViews();
  };

  const filteredProducts = (data?.products || []).filter((p) =>
    statusFilter === 'ALL' ? true : p.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-medium">Products Catalogue</h1>
          <p className="text-xs text-espresso/65">Edit prices, descriptions, SKUs, publish state, archive, or delete products.</p>
        </div>
        <button onClick={openCreate} className="btn-primary py-2">Add Product</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'ACTIVE', 'DRAFT', 'ARCHIVED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
              statusFilter === st
                ? 'bg-espresso text-ivory'
                : 'border border-espresso/15 bg-white text-espresso/75 hover:border-terracotta'
            }`}
          >
            {st === 'ALL' ? 'All Products' : st}
          </button>
        ))}
      </div>

      {formError ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700">
          {formError}
        </div>
      ) : null}

      {showForm ? (
        <form onSubmit={handleSave} className="grid gap-4 rounded-2xl border border-espresso/15 bg-white p-6 sm:grid-cols-2">
          <h2 className="font-serif text-2xl sm:col-span-2">{editing ? `Edit ${editing.name}` : 'Create Product'}</h2>
          <input required placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="input-boutique" />
          <input required placeholder="Product Name (e.g. Golden Glow – 3-Piece Earring Collection)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-boutique" />
          <input placeholder="URL Slug (auto if blank)" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="input-boutique" />
          <div>
            <input
              required
              list="rooproom-category-suggestions"
              placeholder="Product Type / Category (e.g. Rings, Scrunchies, Earrings)"
              value={form.categoryName}
              onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
              className="input-boutique"
            />
            <datalist id="rooproom-category-suggestions">
              {catData?.categories.map((c) => <option key={c.id} value={c.name} />)}
            </datalist>
          </div>
          <input placeholder="Brand (e.g. RoopRoom)" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="input-boutique" />
          <input placeholder="Style (e.g. Minimal • Modern • Elegant)" value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })} className="input-boutique" />
          <input placeholder="Short Tagline / Subtitle (optional)" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="input-boutique sm:col-span-2" />
          <input required type="number" placeholder="Cost Price" value={form.baseCostPrice} onChange={(e) => setForm({ ...form, baseCostPrice: e.target.value })} className="input-boutique" />
          <input required type="number" placeholder="Selling Price" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} className="input-boutique" />
          <input type="number" placeholder="Compare-at / MRP" value={form.compareAtPrice} onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })} className="input-boutique" />
          <div className="flex flex-wrap items-center gap-2">
            <input
              required
              type="number"
              min={0}
              placeholder="Stock Quantity"
              value={form.initialStock}
              onChange={(e) => setForm({ ...form, initialStock: e.target.value })}
              className="input-boutique flex-1 min-w-[120px]"
            />
            {[1, 5, 10].map((inc) => (
              <button
                key={inc}
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    initialStock: String(Math.max(0, Number(prev.initialStock || 0)) + inc),
                  }))
                }
                className="rounded-xl border border-espresso/20 bg-sand/30 px-2.5 py-2 text-xs font-semibold text-espresso hover:bg-espresso hover:text-ivory"
              >
                +{inc}
              </button>
            ))}
          </div>
          <div className="space-y-3 rounded-xl border border-espresso/15 bg-sand/20 p-4 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-espresso/75">
                Product Pictures ({form.imageUrls.length}/10)
              </label>
              <span className="text-[11px] text-espresso/60">
                Select one or more photos (JPEG, PNG, WEBP)
              </span>
            </div>

            {form.imageUrls.length > 0 ? (
              <div className="flex flex-wrap gap-3">
                {form.imageUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative w-24 overflow-hidden rounded-xl border border-espresso/15 bg-white shadow-sm"
                  >
                    <img src={url} alt={`Product ${idx + 1}`} className="h-24 w-24 object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImageAt(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-espresso/85 text-ivory hover:bg-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    {idx === 0 ? (
                      <span className="block bg-espresso py-0.5 text-center text-[10px] font-medium text-ivory">
                        Primary
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makePrimaryImage(idx)}
                        className="block w-full bg-sand/70 py-0.5 text-center text-[10px] font-medium text-espresso hover:bg-terracotta hover:text-ivory"
                      >
                        Set Primary
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-dashed border-espresso/20 bg-white/70 p-3 text-xs text-espresso/60">
                <ImageIcon className="h-5 w-5 shrink-0 text-espresso/40" />
                <span>No photos added yet. Upload multiple photos from your device or add image URLs below.</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="btn-secondary cursor-pointer py-2 px-4 text-xs">
                <Upload className="h-3.5 w-3.5" />
                {uploadingImage
                  ? 'Uploading Photos...'
                  : form.imageUrls.length > 0
                    ? 'Add More Photos from Device'
                    : 'Upload Photos from Device'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePictureUpload}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>

              <div className="flex min-w-[220px] flex-1 gap-2">
                <input
                  placeholder="Or paste an image URL (https://...)"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                  className="input-boutique py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="btn-secondary shrink-0 py-1.5 px-3 text-xs"
                >
                  Add URL
                </button>
              </div>
            </div>

            {uploadError ? <p className="text-xs text-red-700">{uploadError}</p> : null}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-espresso/70">
              Product Description & Design Details
            </label>
            <textarea
              required
              placeholder={'Write your intro, features, or designs (line breaks and bullet points like "• Classic Gold Ball Studs: ..." are preserved on the product page)'}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-boutique"
              rows={6}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-espresso/70">
              Product Highlights (one point per line)
            </label>
            <textarea
              placeholder={'• Elegant gold-tone finish\n• Three versatile styles\n• Easy to pair with ethnic and western outfits\n• A beautiful gifting choice'}
              value={form.highlightsText}
              onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
              className="input-boutique"
              rows={4}
            />
          </div>
          <input
            placeholder="Material & Care Instructions (optional)"
            value={form.materialCare}
            onChange={(e) => setForm({ ...form, materialCare: e.target.value })}
            className="input-boutique sm:col-span-2"
          />
          <div className="flex flex-wrap gap-5 text-xs text-espresso/85 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isNewArrival}
                onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                className="accent-espresso"
              />
              Show in New Arrivals
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isBestSeller}
                onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                className="accent-espresso"
              />
              Show in Best Sellers
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                className="accent-espresso"
              />
              Featured Collection
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={uploadingImage || saving} className="btn-primary py-2">
                {saving ? 'Saving...' : 'Save Product'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary py-2">Cancel</button>
            </div>
            {editing ? (
              <div className="flex flex-wrap gap-2">
                {editing.status !== 'ARCHIVED' ? (
                  <button
                    type="button"
                    onClick={() => handleArchive(editing.id)}
                    className="rounded-full border border-espresso/25 px-4 py-2 text-xs font-medium text-espresso hover:bg-sand/50"
                  >
                    Archive Product
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(editing)}
                    className="rounded-full border border-espresso/25 px-4 py-2 text-xs font-medium text-espresso hover:bg-sand/50"
                  >
                    Restore to Active
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(editing)}
                  className="rounded-full border border-red-300 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  Delete Product
                </button>
              </div>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {filteredProducts.map((p) => {
          const totalStock = (p.inventory || []).reduce((s: number, i: any) => s + i.availableQty, 0);
          return (
            <div key={p.id} className="rounded-2xl border border-espresso/10 bg-white p-4 space-y-3">
              <div className="flex items-start gap-3">
                <img
                  src={p.images?.[0]?.url || '/images/placeholder.svg'}
                  alt={p.name}
                  className="h-14 w-14 shrink-0 rounded-xl border border-espresso/10 object-cover bg-sand/30"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-espresso">{p.name}</p>
                  <p className="font-mono text-[11px] text-espresso/60">{p.sku} • {p.category?.name || 'Uncategorised'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span>{formatINR(p.baseCostPrice)} / <strong>{formatINR(p.sellingPrice)}</strong> • Stock: <strong>{totalStock}</strong></span>
                    <button
                      type="button"
                      onClick={() => handleQuickStockAdjust(p.id, 1)}
                      className="rounded-full border border-espresso/20 bg-sand/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-espresso hover:text-ivory"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickStockAdjust(p.id, 5)}
                      className="rounded-full border border-espresso/20 bg-sand/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-espresso hover:text-ivory"
                    >
                      +5
                    </button>
                  </p>
                </div>
                <button onClick={() => handleToggleStatus(p)} className="shrink-0 rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-medium">
                  {p.status}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-espresso/10 pt-2.5 text-xs">
                <button
                  onClick={() => openEdit(p)}
                  className="rounded-full border border-espresso/20 px-3 py-1 font-medium text-espresso hover:border-terracotta"
                >
                  Edit
                </button>
                {p.status !== 'ARCHIVED' ? (
                  <button
                    onClick={() => handleArchive(p.id)}
                    className="rounded-full border border-espresso/20 px-3 py-1 font-medium text-espresso/80 hover:bg-sand/40"
                  >
                    Archive
                  </button>
                ) : (
                  <button
                    onClick={() => handleToggleStatus(p)}
                    className="rounded-full border border-espresso/20 px-3 py-1 font-medium text-espresso hover:bg-sand/40"
                  >
                    Restore
                  </button>
                )}
                <button
                  onClick={() => handleDelete(p)}
                  className="rounded-full border border-red-300 bg-red-50 px-3 py-1 font-medium text-red-700 hover:bg-red-100"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-espresso/10 bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">Product</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Price & Stock</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map((p) => {
              const totalStock = (p.inventory || []).reduce((s: number, i: any) => s + i.availableQty, 0);
              return (
                <tr key={p.id} className="border-b border-espresso/5">
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.images?.[0]?.url || '/images/placeholder.svg'}
                        alt={p.name}
                        className="h-10 w-10 shrink-0 rounded-lg border border-espresso/10 object-cover bg-sand/30"
                      />
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="font-mono text-[11px] text-espresso/55">{p.sku}</p>
                        {p.isSampleData ? <span className="text-[10px] text-terracotta">Sample Data</span> : null}
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5">{p.category?.name}</td>
                  <td className="p-3.5">
                    <div>{formatINR(p.baseCostPrice)} / <strong>{formatINR(p.sellingPrice)}</strong></div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-espresso/75">
                      <span>Stock: <strong>{totalStock}</strong></span>
                      <button
                        type="button"
                        onClick={() => handleQuickStockAdjust(p.id, 1)}
                        className="rounded-full border border-espresso/20 bg-sand/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-espresso hover:text-ivory"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickStockAdjust(p.id, 5)}
                        className="rounded-full border border-espresso/20 bg-sand/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-espresso hover:text-ivory"
                      >
                        +5
                      </button>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <button onClick={() => handleToggleStatus(p)} className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-medium">
                      {p.status}
                    </button>
                  </td>
                  <td className="p-3.5">
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <button
                        onClick={() => openEdit(p)}
                        className="rounded-full border border-espresso/20 px-2.5 py-1 font-medium text-espresso hover:border-terracotta"
                      >
                        Edit
                      </button>
                      {p.status !== 'ARCHIVED' ? (
                        <button
                          onClick={() => handleArchive(p.id)}
                          className="rounded-full border border-espresso/20 px-2.5 py-1 font-medium text-espresso/80 hover:bg-sand/40"
                        >
                          Archive
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleStatus(p)}
                          className="rounded-full border border-espresso/20 px-2.5 py-1 font-medium text-espresso hover:bg-sand/40"
                        >
                          Restore
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(p)}
                        className="rounded-full border border-red-300 bg-red-50 px-2.5 py-1 font-medium text-red-700 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminCategoriesPage() {
  const { data, refetch } = useQuery<{ categories: any[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/admin/categories'),
  });
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingCatImg, setUploadingCatImg] = useState(false);

  const handleCatUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCatImg(true);
    try {
      const res = await uploadAdminImage(file);
      setImageUrl(res.url);
    } finally {
      setUploadingCatImg(false);
      e.target.value = '';
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description,
        ...(imageUrl ? { imageUrl } : {}),
      }),
    });
    setName('');
    setDescription('');
    setImageUrl('');
    refetch();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-medium">Categories</h1>
      <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-3 rounded-2xl border border-espresso/10 bg-white p-5">
        <input required placeholder="Category Name" value={name} onChange={(e) => setName(e.target.value)} className="input-boutique sm:w-48" />
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="input-boutique flex-1 min-w-[180px]" />
        <label className="btn-secondary cursor-pointer py-2 px-3.5 text-xs">
          <Upload className="h-3.5 w-3.5" />
          {uploadingCatImg ? 'Uploading...' : imageUrl ? 'Photo Ready' : 'Upload Photo'}
          <input type="file" accept="image/*" onChange={handleCatUpload} disabled={uploadingCatImg} className="hidden" />
        </label>
        <input placeholder="Or image URL" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className="input-boutique sm:w-48" />
        <button type="submit" disabled={uploadingCatImg} className="btn-primary py-2">Add Category</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-3">
        {data?.categories.map((c) => (
          <div key={c.id} className="rounded-2xl border border-espresso/10 bg-white p-5">
            {c.imageUrl ? (
              <img src={c.imageUrl} alt={c.name} className="mb-3 h-28 w-full rounded-xl object-cover bg-sand/30" />
            ) : null}
            <h3 className="font-serif text-2xl">{c.name}</h3>
            <p className="text-xs text-terracotta">/{c.slug} • {c._count?.products || 0} products</p>
            <p className="mt-2 text-xs text-espresso/75">{c.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminInventoryPage() {
  const { data, refetch } = useQuery<{ items: any[]; locations: any[]; movements: any[] }>({
    queryKey: ['admin-inventory'],
    queryFn: () => apiFetch('/admin/inventory'),
  });
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [delta, setDelta] = useState('10');
  const [note, setNote] = useState('Studio restock');

  const handleAdjust = async (inventoryId: string, type: 'RESTOCK' | 'DAMAGE' | 'ADJUSTMENT') => {
    await apiFetch('/admin/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({ inventoryId, type, quantityDelta: Number(delta), note }),
    });
    setAdjusting(null);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-medium">Centralised Inventory</h1>
        <p className="text-xs text-espresso/65">Single source of truth across ROOPROOM Website and all omnichannel marketplaces.</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-espresso/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-espresso/10 bg-sand/40 text-xs uppercase text-espresso/65">
            <tr>
              <th className="p-3.5">SKU</th>
              <th className="p-3.5">Product / Variant</th>
              <th className="p-3.5">Location</th>
              <th className="p-3.5">Available</th>
              <th className="p-3.5">Reserved</th>
              <th className="p-3.5">Reorder</th>
              <th className="p-3.5">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((inv) => (
              <tr key={inv.id} className="border-b border-espresso/5">
                <td className="p-3.5 font-mono text-xs">{inv.variant?.sku || inv.product.sku}</td>
                <td className="p-3.5">
                  {inv.product.name} {inv.variant ? `(${inv.variant.title})` : ''}
                </td>
                <td className="p-3.5 text-xs">{inv.location.code}</td>
                <td className={`p-3.5 font-semibold ${inv.availableQty <= inv.reorderLevel ? 'text-red-700' : ''}`}>
                  {inv.availableQty}
                </td>
                <td className="p-3.5">{inv.reservedQty}</td>
                <td className="p-3.5">{inv.reorderLevel}</td>
                <td className="p-3.5">
                  {adjusting === inv.id ? (
                    <div className="flex flex-wrap gap-1.5">
                      <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} className="input-boutique w-20 py-1 text-xs" />
                      <input value={note} onChange={(e) => setNote(e.target.value)} className="input-boutique w-32 py-1 text-xs" />
                      <button onClick={() => handleAdjust(inv.id, 'RESTOCK')} className="rounded bg-espresso px-2 py-1 text-xs text-ivory">Apply</button>
                    </div>
                  ) : (
                    <button onClick={() => setAdjusting(inv.id)} className="text-xs text-terracotta underline">Adjust Stock</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-espresso/10 bg-white p-5">
        <h2 className="font-serif text-2xl font-medium">Recent Stock Movements</h2>
        <div className="mt-3 space-y-2 text-xs">
          {data?.movements.slice(0, 12).map((m) => (
            <div key={m.id} className="flex justify-between border-b border-espresso/5 pb-1.5">
              <span>
                <strong>{m.type}</strong> ({m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}) — {m.inventory.product.name} • {m.note}
              </span>
              <span className="text-espresso/55">{new Date(m.createdAt).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
