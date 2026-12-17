import {createRoot} from 'react-dom/client'
import OsloDemo from './index'
const root=createRoot(document.getElementById('demo')!)
let run=0
function replay(){root.render(<OsloDemo key={++run}/>)}
document.getElementById('again')!.addEventListener('click',replay)
replay()
