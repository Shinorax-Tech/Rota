import { Wordmark } from '@/components/app/brand'
import { useEffect, useRef, useState } from 'react'
import { WelcomeScreen } from '@/components/ui/onboarding-welcome-screen'
import { OnboardingForm } from '@/components/ui/onboarding-form'
import { MessageLoading } from '@/components/ui/message-loading'
import { FullPageLoading } from '@/components/app/full-page-loading'
import { MemberAvatar } from '@/components/app/member-avatar'
import { ImageCropper } from '@/components/ui/avatar-upload-utils/image-cropper'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { normalizeUsername, useFlat } from '@/lib/store'
import { rpcOrMissing, supabase, uploadAvatar } from '@/lib/supabase'

const SEEN = 'flat-tasks:seen-welcome'
const WELCOME_IMG = '/art-welcome.svg'
const BANNER_IMG = '/art-banner.svg'

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-svh items-center justify-center bg-muted/30 p-4 pt-[max(1rem,env(safe-area-inset-top))]">{children}</div>
)

const Link = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} className="text-sm text-muted-foreground hover:underline">
    {children}
  </button>
)

/* ─── Signed out: welcome → create account / log in ─────────────────────── */

export function SignedOut() {
  const { invite } = useFlat()
  const [step, setStep] = useState<'welcome' | 'create' | 'login'>(() => (localStorage.getItem(SEEN) ? 'login' : 'welcome'))

  if (step === 'welcome')
    return (
      <WelcomeScreen
        className="min-h-svh"
        imageUrl={WELCOME_IMG}
        title={
          <span className="flex flex-col items-center gap-3">
            <span className="text-2xl font-extralight">Welcome to</span>
            <Wordmark className="h-20" />
          </span>
        }
        description={
          invite
            ? 'You’ve been invited to an apartment. Create an account or log in, and the admin can let you in.'
            : 'Chores, a shared calendar and whose turn it is, for everyone in your flat.'
        }
        buttonText="Create an account"
        onButtonClick={() => {
          localStorage.setItem(SEEN, '1')
          setStep('create')
        }}
        secondaryActionText={
          <>
            Already have an account? <span className="ml-1 font-semibold text-primary">Log in</span>
          </>
        }
        onSecondaryActionClick={() => {
          localStorage.setItem(SEEN, '1')
          setStep('login')
        }}
      />
    )

  return step === 'create' ? <CreateAccount onLogin={() => setStep('login')} /> : <LogIn onCreate={() => setStep('create')} />
}

function CreateAccount({ onLogin }: { onLogin: () => void }) {
  const { signUp } = useFlat()
  const file = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [toCrop, setToCrop] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <Page>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) setToCrop(f) // crop it to a round square before using it
        }}
      />
      <ImageCropper
        file={toCrop}
        cropShape="round"
        aspect={1}
        output={{ maxWidth: 512, maxHeight: 512, type: 'image/webp', quality: 0.9 }}
        title="Crop your photo"
        onCrop={(cropped) => {
          setPhoto(cropped)
          setPreview(URL.createObjectURL(cropped))
          setToCrop(null)
        }}
        onCancel={() => setToCrop(null)}
      />
      <OnboardingForm
        imageSrc={BANNER_IMG}
        avatarSrc={preview}
        avatarFallback={name.trim().replace(/^@/, '').slice(0, 1).toUpperCase() || '?'}
        avatarColor={preview ? undefined : '#7c5cff'}
        avatarTitle={name.trim() ? `@${normalizeUsername(name)}` : 'Your avatar'}
        avatarHint={photo ? 'Looks good!' : 'JPG, PNG or WebP. Cropped to a square.'}
        title="Create your account"
        description="Add a photo, pick a username and a 4-digit PIN."
        inputPlaceholder="username"
        inputFormat={cleanUsername}
        inputHint="2–24 letters or numbers. Dots and underscores are fine, no spaces."
        pinPlaceholder="Choose a 4-digit PIN"
        buttonText="Create account"
        onUploadClick={() => file.current?.click()}
        uploadText={photo ? 'Change' : 'Upload'}
        onValueChange={setName}
        isSubmitting={busy}
        error={error}
        onSubmit={async (username, pin) => {
          setBusy(true)
          setError(null)
          try {
            const avatarUrl = photo ? await uploadAvatar(photo) : null
            const err = await signUp({ username, pin, avatarUrl })
            setError(err)
          } catch {
            setError('The photo could not be uploaded. Try another one, or skip it.')
          }
          setBusy(false)
        }}
        footer={<Link onClick={onLogin}>Already have an account? Log in</Link>}
      />
    </Page>
  )
}

/** Usernames are letters, numbers, dots and underscores: drop anything else as it's typed */
const cleanUsername = (v: string) => v.replace(/^@/, '').replace(/[^A-Za-z0-9_.]/g, '').slice(0, 24)

function LogIn({ onCreate }: { onCreate: () => void }) {
  const { logIn } = useFlat()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<{ display_name: string; avatar_url: string | null; color: string } | null>(null)
  const lookup = useRef<number>(undefined)

  return (
    <Page>
      <OnboardingForm
        imageSrc={BANNER_IMG}
        avatarSrc={found?.avatar_url}
        avatarFallback={found?.display_name.slice(0, 1).toUpperCase() ?? '?'}
        avatarColor={found?.color}
        avatarTitle={found ? found.display_name : 'Welcome back'}
        avatarHint={found ? 'Now type your PIN' : 'Type your username'}
        title="Log in"
        description="Your username and 4-digit PIN."
        inputPlaceholder="username"
        inputFormat={cleanUsername}
        pinPlaceholder="Your 4-digit PIN"
        buttonText="Log in"
        isSubmitting={busy}
        error={error}
        onValueChange={(v) => {
          // Show the person's avatar as soon as the username matches
          window.clearTimeout(lookup.current)
          lookup.current = window.setTimeout(async () => {
            const name = normalizeUsername(v)
            const res = await rpcOrMissing<{ display_name: string; avatar_url: string | null; color: string } | null>('public_profile', { p_username: name })
            if (!res.missing) return setFound(res.data ?? null)
            const { data } = await supabase.from('users').select('display_name, avatar_url, color').eq('username', name).maybeSingle()
            setFound(data)
          }, 300)
        }}
        onSubmit={async (username, pin) => {
          setBusy(true)
          setError(await logIn(username, pin))
          setBusy(false)
        }}
        footer={<Link onClick={onCreate}>New here? Create an account</Link>}
      />
    </Page>
  )
}

/* ─── Signed in, no apartment yet ──────────────────────────────────────── */

export function NoApartment() {
  const { user, invite, myRequest, joinByInvite, logout } = useFlat()
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const started = useRef(false)

  // Opened from an invite link: send the join request straight away
  useEffect(() => {
    if (invite && !started.current) {
      started.current = true
      void joinByInvite(invite).then(setInviteError)
    }
  }, [invite, joinByInvite])

  if (invite && !inviteError) return <FullPageLoading label="Sending your join request…" />
  if (myRequest?.status === 'pending') return <Waiting />

  const who = { name: user?.display_name ?? '', color: user?.color ?? '#0d9488', avatarUrl: user?.avatar_url }
  const footer = (
    <div className="flex flex-col items-center gap-1">
      <Link onClick={() => setMode(mode === 'create' ? 'join' : 'create')}>
        {mode === 'create' ? 'Got an apartment ID? Join instead' : 'Start a new apartment instead'}
      </Link>
      <Link onClick={logout}>Log out</Link>
    </div>
  )

  return (
    <Page>
      {mode === 'create' ? (
        <CreateApartment who={who} footer={footer} note={inviteError ?? (myRequest?.status === 'declined' ? 'Your last join request was declined.' : null)} />
      ) : (
        <JoinApartment who={who} footer={footer} />
      )}
    </Page>
  )
}

type Who = { name: string; color: string; avatarUrl?: string | null }

function CreateApartment({ who, footer, note }: { who: Who; footer: React.ReactNode; note: string | null }) {
  const { createApartment } = useFlat()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(note)
  return (
    <OnboardingForm
      imageSrc={BANNER_IMG}
      avatarSrc={who.avatarUrl}
      avatarFallback={who.name.slice(0, 1).toUpperCase()}
      avatarColor={who.color}
      avatarTitle={`Hi ${who.name}!`}
      avatarHint="You’ll be the admin"
      title="Create your apartment"
      description="Give it a name. You’ll get an ID and an invite link for your flatmates."
      inputPlaceholder="e.g. Pinneberg WG"
      inputIcon="home"
      buttonText="Create apartment"
      isSubmitting={busy}
      error={error}
      onSubmit={async (name) => {
        setBusy(true)
        setError(await createApartment(name))
        setBusy(false)
      }}
      footer={footer}
    />
  )
}

function JoinApartment({ who, footer }: { who: Who; footer: React.ReactNode }) {
  const { requestJoin } = useFlat()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <OnboardingForm
      imageSrc={BANNER_IMG}
      avatarSrc={who.avatarUrl}
      avatarFallback={who.name.slice(0, 1).toUpperCase()}
      avatarColor={who.color}
      avatarTitle={`Hi ${who.name}!`}
      avatarHint="The admin will get your request"
      title="Join an apartment"
      description="Type the 6-character apartment ID your flatmate gave you."
      inputPlaceholder="Apartment ID, e.g. K7Q2MX"
      inputIcon="hash"
      inputFormat={(v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}
      buttonText="Ask to join"
      isSubmitting={busy}
      error={error}
      onSubmit={async (id) => {
        setBusy(true)
        setError(await requestJoin(id))
        setBusy(false)
      }}
      footer={footer}
    />
  )
}

function Waiting() {
  const { user, myRequest, cancelRequest, logout } = useFlat()
  const [busy, setBusy] = useState(false)
  return (
    <Page>
      <Card className="w-full max-w-md rounded-2xl">
        <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
          <MemberAvatar member={{ name: user?.display_name ?? '', color: user?.color ?? '#0d9488', avatarUrl: user?.avatar_url }} className="size-16" />
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Request sent</h1>
            <p className="text-muted-foreground">
              Waiting for the admin of <span className="font-medium text-foreground">{myRequest?.apartment?.name ?? myRequest?.apartment_id}</span> to
              accept you. This page updates by itself.
            </p>
          </div>
          <MessageLoading className="text-primary" />
          <div className="flex w-full flex-col gap-2">
            <Button
              variant="outline"
              className="h-12"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await cancelRequest()
                setBusy(false)
              }}
            >
              {busy ? <MessageLoading /> : 'Cancel request'}
            </Button>
            <Button variant="ghost" onClick={logout}>
              Log out
            </Button>
          </div>
        </CardContent>
      </Card>
    </Page>
  )
}
