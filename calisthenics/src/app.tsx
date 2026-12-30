import { useRoute } from './router.ts'
import { useApp } from './state.ts'
import ExerciseScreen from './screens/exercise/index.tsx'
import SessionScreen from './screens/session/index.tsx'

export function App() {
  const [name, id] = useRoute(), app = useApp()
  const screen = name === 'session' ? <SessionScreen /> : <ExerciseScreen id={id ?? 'push-up'} />
  return <>{app.problem && <div class="toast" role="alert">{app.problem}</div>}{screen}{app.live && name !== 'session' && <a class="btn main big resume" href="#/session">Return to your workout</a>}</>
}
