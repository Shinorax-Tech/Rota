const label = document.querySelector('#status')
const button = document.querySelector('button')
async function start() {
  const config = await fetch('/admin/clerk.local.json',{cache:'no-store'})
  if (!config.ok) throw new Error()
  const {publishableKey,frontendApi} = await config.json()
  if (!/^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(frontendApi) || !publishableKey.startsWith('pk_test_')) throw new Error()
  const script = document.createElement('script')
  script.dataset.clerkPublishableKey = publishableKey
  script.crossOrigin = 'anonymous'
  script.src = 'https://' + frontendApi + '/npm/@clerk/clerk-js@5/dist/clerk.browser.js'
  await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script)})
  await window.Clerk.load()
  if (!window.Clerk.session) {
    label.textContent = 'Sign in with your test operator account.'
    window.Clerk.mountSignIn(document.querySelector('main').appendChild(document.createElement('div')))
    return
  }
  label.textContent = 'Use a recent second factor to verify access.'
  button.disabled = false
  button.onclick = async () => {
    try {
      const token = await window.Clerk.session.getToken()
      const response = await fetch('/api/v1/admin/probe',{headers:{Authorization:'Bearer '+token}})
      label.textContent = response.ok && (await response.json()).authorized ? 'Operator access verified.' : 'Access denied.'
    } catch { label.textContent = 'Unable to verify access.' }
  }
}
start().catch(()=>{label.textContent='Operator access unavailable. Configure the test Clerk instance.'})
