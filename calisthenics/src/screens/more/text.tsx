/** Words shown in two places: first launch and More. */
export const TERMS = 'https://www.youtube.com/t/terms', GOOGLE_PRIVACY = 'https://policies.google.com/privacy'

export const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

export const SafetyText = () => <ul>
  <li>This app is not medical advice.</li>
  <li>Stop at once if you feel sharp pain or chest pain, or if you feel faint or dizzy.</li>
  <li>Ask a doctor before you start if you have a health condition, are pregnant, or are coming back from an injury.</li>
  <li>Check that bars, benches and rings can hold you, and give yourself room to step off safely.</li>
</ul>

export const PrivacyText = () => <>
  <p><b>Your training data stays on this phone.</b> There are no accounts, no tracking and no adverts. We cannot see your workouts. A backup goes only where you choose to save or share it.</p>
  <p>The app is served by GitHub Pages. Like any web host, it can see your internet address when the app loads.</p>
  <p><b>YouTube.</b> Some exercises offer a video that uses YouTube services. YouTube is contacted only after you tap to play it, and Google may then collect data about you, as its privacy policy describes.</p>
  <ul>
    <li><Out href={GOOGLE_PRIVACY}>Google Privacy Policy</Out></li>
    <li><Out href={TERMS}>YouTube Terms of Service</Out></li>
  </ul>
</>
