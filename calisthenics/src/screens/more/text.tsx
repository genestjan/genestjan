/** Words shown in two places: first launch and More. */
export const TERMS = 'https://www.youtube.com/t/terms', GOOGLE_PRIVACY = 'https://policies.google.com/privacy'

export const Out = ({ href, children }: { href: string; children: string }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>

export const SafetyText = () => <ul>
  <li>This app is not medical advice.</li>
  <li>Stop at once if you feel sharp pain, chest pain, unusual breathlessness, or feel faint or dizzy. If it does not pass quickly, call your local emergency number.</li>
  <li>Ask a doctor first if you have a health condition, are pregnant or are coming back from an injury.</li>
  <li>If you are under 18, train only with a parent or guardian's agreement and supervision.</li>
  <li>You need only a floor and a wall. Check the floor does not slip and the wall is solid and clear.</li>
  <li>Before punches, kicks and dodges, clear two big steps of space around you. Strike the air, never a person or a wall.</li>
  <li>Before any handstand, clear the space around you and practise how to come down.</li>
  <li>Give yourself room to step off safely.</li>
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
