import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { CalendarClock, ImagePlus, Pencil, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import type { AuthUser } from '../../types/auth.types'
import {
  createHomeBannerCampaign,
  deleteHomeBannerCampaign,
  getHomeBannerCampaigns,
  getHomeBannerImage,
  setDefaultHomeBannerEnabled,
  updateHomeBannerCampaign,
  type HomeBannerCampaign,
  type HomeBannerCampaignInput,
  type HomeBannerCampaignType,
} from './homeBannerService'
import './homeBanners.css'

const MAX_FILE_BYTES = 5 * 1024 * 1024
const imageAccept = 'image/jpeg,image/png,image/webp,image/gif'

type BannerForm = {
  title: string
  campaignType: HomeBannerCampaignType
  customTypeLabel: string
  altText: string
  startsAt: string
  endsAt: string
  displayOrder: string
  isActive: boolean
  desktopFile: File | null
  mobileFile: File | null
  removeMobileImage: boolean
}

const emptyForm = (): BannerForm => ({
  title: '',
  campaignType: 'offer',
  customTypeLabel: '',
  altText: '',
  startsAt: '',
  endsAt: '',
  displayOrder: '0',
  isActive: true,
  desktopFile: null,
  mobileFile: null,
  removeMobileImage: false,
})

function localDateTimeInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function fileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error(`The selected image "${file.name}" could not be read.`))
        return
      }
      const separator = reader.result.indexOf(',')
      if (separator < 0) {
        reject(new Error(`The selected image "${file.name}" could not be encoded.`))
        return
      }
      resolve(reader.result.slice(separator + 1))
    }
    reader.onerror = () => reject(new Error(`The selected image "${file.name}" could not be read.`))
    reader.readAsDataURL(file)
  })
}

function readSelectedFile(event: ChangeEvent<HTMLInputElement>, field: 'desktopFile' | 'mobileFile', setForm: (update: (current: BannerForm) => BannerForm) => void, setError: (message: string) => void) {
  const file = event.currentTarget.files?.[0] ?? null
  event.currentTarget.value = ''
  if (file && file.size > MAX_FILE_BYTES) {
    setError('Each banner image must be 5 MB or smaller.')
    return
  }
  if (file && !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    setError('Choose a JPEG, PNG, WebP, or GIF image.')
    return
  }
  setError('')
  setForm((current) => ({
    ...current,
    [field]: file,
    ...(field === 'mobileFile' && file ? { removeMobileImage: false } : {}),
  }))
}

function formatCampaignType(type: HomeBannerCampaignType, customTypeLabel?: string | null) {
  if (type === 'custom') return customTypeLabel || 'Custom'
  const labels: Record<Exclude<HomeBannerCampaignType, 'custom'>, string> = {
    festival: 'Festival',
    offer: 'Offers',
    weekend: 'Weekend offers',
    combo: 'Combo offers',
    new_offers: 'New offers',
    user_offers: 'User offers',
  }
  return labels[type]
}

function campaignInput(form: BannerForm, desktopBase64?: string, mobileBase64?: string): HomeBannerCampaignInput {
  return {
    title: form.title.trim(),
    campaignType: form.campaignType,
    customTypeLabel: form.campaignType === 'custom' ? form.customTypeLabel.trim() : null,
    altText: form.altText.trim(),
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    displayOrder: Number(form.displayOrder),
    isActive: form.isActive,
    ...(desktopBase64 && form.desktopFile
      ? { contentType: form.desktopFile.type, imageBase64: desktopBase64 }
      : {}),
    ...(mobileBase64 && form.mobileFile
      ? { mobileContentType: form.mobileFile.type, mobileImageBase64: mobileBase64 }
      : {}),
    ...(form.removeMobileImage ? { removeMobileImage: true } : {}),
  }
}

export function HomeBannersPage({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  const [campaigns, setCampaigns] = useState<HomeBannerCampaign[]>([])
  const [defaultEnabled, setDefaultEnabled] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<BannerForm>(emptyForm)
  const [editing, setEditing] = useState<HomeBannerCampaign | null>(null)
  const [imageUrls, setImageUrls] = useState<Record<string, { desktop: string; mobile?: string }>>({})
  const imageUrlsRef = useRef<string[]>([])

  const loadCampaigns = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    try {
      const result = await getHomeBannerCampaigns()
      setCampaigns(result)
      const defaultCampaign = result.find((campaign) => campaign.isDefault)
      setDefaultEnabled(defaultCampaign?.isActive ?? false)
      setError('')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Banner campaigns could not be loaded.')
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getHomeBannerCampaigns()
      .then((result) => {
        if (!active) return
        setCampaigns(result)
        const defaultCampaign = result.find((campaign) => campaign.isDefault)
        setDefaultEnabled(defaultCampaign?.isActive ?? false)
        setError('')
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Banner campaigns could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadImages = async () => {
      const nextUrls: Record<string, { desktop: string; mobile?: string }> = {}
      const createdUrls: string[] = []
      try {
        await Promise.all(campaigns.filter((campaign) => !campaign.isDefault).map(async (campaign) => {
          const desktopBlob = await getHomeBannerImage(campaign.id)
          const desktop = URL.createObjectURL(desktopBlob)
          createdUrls.push(desktop)
          let mobile: string | undefined
          if (campaign.hasMobileImage) {
            const mobileBlob = await getHomeBannerImage(campaign.id, 'mobile')
            mobile = URL.createObjectURL(mobileBlob)
            createdUrls.push(mobile)
          }
          nextUrls[campaign.id] = { desktop, ...(mobile ? { mobile } : {}) }
        }))
        if (active) {
          imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
          imageUrlsRef.current = createdUrls
          setImageUrls(nextUrls)
        } else {
          createdUrls.forEach((url) => URL.revokeObjectURL(url))
        }
      } catch (imageError) {
        createdUrls.forEach((url) => URL.revokeObjectURL(url))
        if (active) setError(imageError instanceof Error ? imageError.message : 'Banner previews could not be loaded.')
      }
    }
    if (campaigns.length) void loadImages()
    else {
      imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      imageUrlsRef.current = []
    }
    return () => {
      active = false
    }
  }, [campaigns])

  useEffect(() => () => imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url)), [])

  function startEditing(campaign: HomeBannerCampaign) {
    setEditing(campaign)
    setForm({
      title: campaign.title,
      campaignType: campaign.campaignType,
      customTypeLabel: campaign.customTypeLabel ?? '',
      altText: campaign.altText ?? '',
      startsAt: localDateTimeInput(campaign.startsAt),
      endsAt: localDateTimeInput(campaign.endsAt),
      displayOrder: String(campaign.displayOrder),
      isActive: campaign.isActive,
      desktopFile: null,
      mobileFile: null,
      removeMobileImage: false,
    })
    setError('')
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function resetForm() {
    setEditing(null)
    setForm(emptyForm())
    setError('')
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!editing && !form.desktopFile) {
      setError('Choose a desktop banner image before saving.')
      return
    }
    if (form.startsAt && form.endsAt && new Date(form.startsAt) >= new Date(form.endsAt)) {
      setError('The end date must be after the start date.')
      return
    }
    setSaving(true)
    try {
      const desktopBase64 = form.desktopFile ? await fileAsBase64(form.desktopFile) : undefined
      const mobileBase64 = form.mobileFile ? await fileAsBase64(form.mobileFile) : undefined
      const input = campaignInput(form, desktopBase64, mobileBase64)
      if (editing) await updateHomeBannerCampaign(editing.id, input)
      else await createHomeBannerCampaign(input)
      setNotice(editing ? 'Banner campaign updated.' : 'Banner campaign created.')
      resetForm()
      await loadCampaigns()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Banner campaign could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleDefault(enabled: boolean) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await setDefaultHomeBannerEnabled(enabled)
      setDefaultEnabled(enabled)
      setNotice(enabled ? 'Default home banner enabled.' : 'Default home banner hidden.')
      await loadCampaigns()
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Default banner setting could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleCampaign(campaign: HomeBannerCampaign) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await updateHomeBannerCampaign(campaign.id, {
        title: campaign.title,
        campaignType: campaign.campaignType,
        customTypeLabel: campaign.customTypeLabel,
        altText: campaign.altText ?? '',
        startsAt: campaign.startsAt,
        endsAt: campaign.endsAt,
        displayOrder: campaign.displayOrder,
        isActive: !campaign.isActive,
      })
      setNotice(campaign.isActive ? 'Banner campaign paused.' : 'Banner campaign enabled.')
      await loadCampaigns()
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Banner campaign could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function removeCampaign(campaign: HomeBannerCampaign) {
    if (!window.confirm(`Delete “${campaign.title}”? This cannot be undone.`)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await deleteHomeBannerCampaign(campaign.id)
      setNotice('Banner campaign deleted.')
      await loadCampaigns()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Banner campaign could not be deleted.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout user={user} roleLabel="Administrator" sectionTitle="Home banners" onLogout={onLogout}>
      <main className="home-banners-page">
        <header className="home-banners-heading">
          <div>
            <p className="eyebrow">CUSTOMER APP</p>
            <h1>Home banners</h1>
            <p>Schedule new and user-created offers, festival promotions, and other banner campaigns for the Bites home carousel.</p>
          </div>
          <button className="sfh-button sfh-button-secondary" type="button" onClick={() => void loadCampaigns(true)} disabled={loading || saving}>
            <RefreshCw size={16} /> Refresh
          </button>
        </header>

        {error && <AutoDismissMessage message={error}><div className="operations-alert operations-alert-error" role="alert">{error}</div></AutoDismissMessage>}
        {notice && <AutoDismissMessage message={notice}><div className="operations-alert operations-alert-success" role="status">{notice}</div></AutoDismissMessage>}

        <section className="home-banner-default">
          <div className="home-banner-default-copy">
            <span className="home-banner-default-icon"><ImagePlus size={19} /></span>
            <div><h2>Built-in home banner</h2><p>Keep the original Surya Food Hub hero in the carousel, or hide it while a campaign is running.</p></div>
          </div>
          <label className="home-banner-switch">
            <input type="checkbox" checked={defaultEnabled} disabled={saving} onChange={(event) => void toggleDefault(event.currentTarget.checked)} />
            <span>{defaultEnabled ? 'Visible' : 'Hidden'}</span>
          </label>
        </section>

        <section className="home-banner-guidance" aria-label="Banner artwork guidance">
          <CalendarClock size={19} />
          <div>
            <strong>Artwork that fits every screen</strong>
            <p>Desktop: 1600 × 680 px. Mobile: 900 × 500 px (optional, recommended). Keep text and logos near the center safe area. JPEG, PNG, WebP, or animated GIF; maximum 5 MB per image. The app preserves proportions and crops only the edges; add a mobile version to control its crop.</p>
          </div>
        </section>

        <section className="home-banner-editor">
          <div className="home-banner-section-heading">
            <div><p className="eyebrow">{editing ? 'EDIT CAMPAIGN' : 'CAMPAIGN EDITOR'}</p><h2>{editing ? 'Update banner' : 'Create a banner'}</h2></div>
            {editing && <button className="sfh-button sfh-button-secondary" type="button" onClick={resetForm}><X size={15} /> Cancel edit</button>}
          </div>
          <form className="home-banner-form" onSubmit={(event) => void submitForm(event)}>
            <label className="home-banner-field">
              <span>Campaign name</span>
              <input required maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. Diwali Feast" />
            </label>
            <label className="home-banner-field">
              <span>Campaign type</span>
              <select value={form.campaignType} onChange={(event) => setForm((current) => ({
                ...current,
                campaignType: event.target.value as HomeBannerCampaignType,
                customTypeLabel: event.target.value === 'custom' ? current.customTypeLabel : '',
              }))}>
                <option value="new_offers">New offers</option>
                <option value="user_offers">User offers</option>
                <option value="festival">Festival</option>
                <option value="offer">Offers</option>
                <option value="weekend">Weekend offers</option>
                <option value="combo">Combo offers</option>
                <option value="custom">Custom type…</option>
              </select>
              <small>The built-in default hero is managed by the switch above.</small>
            </label>
            {form.campaignType === 'custom' && (
              <label className="home-banner-field">
                <span>Custom campaign type</span>
                <input required maxLength={48} value={form.customTypeLabel} onChange={(event) => setForm((current) => ({ ...current, customTypeLabel: event.target.value }))} placeholder="e.g. Lunch specials" />
              </label>
            )}
            <label className="home-banner-field home-banner-field-wide">
              <span>Accessible description <small>(optional)</small></span>
              <input maxLength={180} value={form.altText} onChange={(event) => setForm((current) => ({ ...current, altText: event.target.value }))} placeholder="Describe this banner for screen readers" />
            </label>
            <label className="home-banner-field">
              <span>Start date & time <small>(optional)</small></span>
              <input type="datetime-local" value={form.startsAt} onChange={(event) => setForm((current) => ({ ...current, startsAt: event.target.value }))} />
            </label>
            <label className="home-banner-field">
              <span>End date & time <small>(optional)</small></span>
              <input type="datetime-local" value={form.endsAt} onChange={(event) => setForm((current) => ({ ...current, endsAt: event.target.value }))} />
            </label>
            <label className="home-banner-field">
              <span>Carousel order</span>
              <input type="number" min="0" max="9999" step="1" value={form.displayOrder} onChange={(event) => setForm((current) => ({ ...current, displayOrder: event.target.value }))} />
            </label>
            <label className="home-banner-field home-banner-file">
              <span>Desktop banner {editing ? <small>(leave empty to keep current)</small> : <small>(required)</small>}</span>
              <input type="file" accept={imageAccept} onChange={(event) => readSelectedFile(event, 'desktopFile', setForm, setError)} />
              <small>{form.desktopFile ? `${form.desktopFile.name} · ${(form.desktopFile.size / 1024 / 1024).toFixed(1)} MB` : 'Recommended: 1600 × 680 px'}</small>
            </label>
            <label className="home-banner-field home-banner-file">
              <span>Mobile banner <small>(optional)</small></span>
              <input type="file" accept={imageAccept} onChange={(event) => readSelectedFile(event, 'mobileFile', setForm, setError)} />
              <small>{form.mobileFile ? `${form.mobileFile.name} · ${(form.mobileFile.size / 1024 / 1024).toFixed(1)} MB` : 'Recommended: 900 × 500 px'}</small>
            </label>
            {editing?.hasMobileImage && !form.mobileFile && (
              <label className="home-banner-active">
                <input type="checkbox" checked={form.removeMobileImage} onChange={(event) => setForm((current) => ({ ...current, removeMobileImage: event.target.checked }))} />
                <span>Remove saved mobile artwork</span>
              </label>
            )}
            <label className="home-banner-active">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} />
              <span>Campaign enabled (schedule still applies)</span>
            </label>
            <div className="home-banner-form-actions">
              <button className="sfh-button sfh-button-primary" type="submit" disabled={saving}>
                {editing ? <Pencil size={15} /> : <Plus size={16} />}{saving ? 'Saving…' : editing ? 'Save campaign' : 'Create campaign'}
              </button>
              {editing && <button className="sfh-button sfh-button-secondary" type="button" onClick={resetForm} disabled={saving}>Cancel</button>}
            </div>
          </form>
        </section>

        <section className="home-banner-campaigns">
          <div className="home-banner-section-heading"><div><p className="eyebrow">SCHEDULED & SAVED</p><h2>Campaigns</h2></div><span>{campaigns.filter((campaign) => !campaign.isDefault).length} total</span></div>
          {loading ? <ApiLoadingIndicator label="Loading banner campaigns…" /> : campaigns.filter((campaign) => !campaign.isDefault).length === 0 ? (
            <div className="home-banner-empty"><Upload size={23} /><strong>No banner campaigns yet</strong><span>Upload your first promotion above. It will appear automatically during its scheduled dates.</span></div>
          ) : (
            <div className="home-banner-campaign-list">
              {campaigns.filter((campaign) => !campaign.isDefault).map((campaign) => (
                <article className={`home-banner-campaign${campaign.isActive ? '' : ' is-paused'}`} key={campaign.id}>
                  <div className="home-banner-preview">
                    {imageUrls[campaign.id]?.desktop ? <img src={imageUrls[campaign.id].desktop} alt="" /> : <span><ImagePlus size={22} /></span>}
                    {imageUrls[campaign.id]?.mobile && <small>Mobile artwork added</small>}
                  </div>
                  <div className="home-banner-campaign-info">
                    <div className="home-banner-campaign-title"><h3>{campaign.title}</h3><span className={`home-banner-tag home-banner-tag-${campaign.campaignType}`}>{formatCampaignType(campaign.campaignType, campaign.customTypeLabel)}</span></div>
                    <p>{campaign.startsAt ? `From ${new Date(campaign.startsAt).toLocaleString()}` : 'No start date'}{campaign.endsAt ? ` · Until ${new Date(campaign.endsAt).toLocaleString()}` : ' · No end date'}</p>
                    <span className={`home-banner-status${campaign.isActive ? ' active' : ''}`}>{campaign.isActive ? 'Enabled' : 'Paused'}{campaign.isActive && campaign.startsAt && new Date(campaign.startsAt) > new Date() ? ' · Scheduled' : ''}</span>
                  </div>
                  <div className="home-banner-campaign-actions">
                    <button className="sfh-button sfh-button-secondary" type="button" onClick={() => void toggleCampaign(campaign)} disabled={saving}>{campaign.isActive ? 'Pause' : 'Enable'}</button>
                    <button className="home-banner-icon-button" type="button" aria-label={`Edit ${campaign.title}`} onClick={() => startEditing(campaign)} disabled={saving}><Pencil size={16} /></button>
                    <button className="home-banner-icon-button danger" type="button" aria-label={`Delete ${campaign.title}`} onClick={() => void removeCampaign(campaign)} disabled={saving}><Trash2 size={16} /></button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </AdminLayout>
  )
}
