import { Avatar } from 'stageshow/kit/parts/Avatar'
import { Menu } from 'stageshow/kit/parts/Menu'
import { Row } from 'stageshow/kit/parts/Row'
import { Stage } from 'stageshow/kit/stage'
import { Window } from 'stageshow/kit/window'
import { Collapse } from 'stageshow/kit/motion/Collapse'
import { Popover } from 'stageshow/kit/motion/Popover'
import type { Act } from 'stageshow/kit/act'
import { ChevronDown, Check } from 'lucide-react'
import './hero.css'

type S = { arrival: boolean, menu: boolean, assigned: boolean }
const initial = {arrival:false,menu:false,assigned:false}
const poster = {arrival:true,menu:false,assigned:true}
const rest = {at:'rest',x:.62,y:.63}
async function walkthrough(a: Act<S>) {
  await a.wait(1250)
  a.mark('first-trade')
  await a.set({arrival:true})
  await a.wait(1800)
  await a.move({at:'owner',x:.72,y:.5},{duration:740})
  await a.wait(350)
  await a.click()
  a.mark('choose')
  await a.set({menu:true})
  await a.wait(900)
  await a.move({at:'nia',x:.6,y:.57},{duration:650})
  await a.wait(480)
  await a.click()
  await a.wait(110)
  a.mark('assigned')
  await a.set({menu:false,assigned:true})
  await a.wait(480)
  await a.move(rest,{duration:700})
  await a.wait(3200)
}
const entries = [
 ['Orbit Desk','3 trades · today','$2.8M','Recurring','Nia','#ad9eea'],
 ['Vega North','1 trade · today','$849K','Activated','Remy','#ffa674'],
 ['Nova Loop','3 trades · today','$537K','Recurring','You','#ffdedf'],
 ['Kite Desk','Last trade 37 days ago','$181K','Recurring','Remy','#ffda66'],
 ['Echo Bay','Market maker','$96K','In talks','Nia','#a8c6ff'],
 ['Pico Point','Research','$132K','Prospect','You','#af9aed']
]
function Rail(){
 return <div className="os-rail">
  <div className="os-name">Hyperliquid <ChevronDown size={14}/></div>
  <Row pad={9} title="Home"/><Row pad={9} title="Set up Oslo"/>
  <div className="os-group">Channels</div>
  <Row pad={9} title={<><b>#</b> Needs an owner</>}/>
  <Row pad={9} title={<><b>#</b> Recent trades</>}/>
  <div className="os-group">Audiences</div>
  <Row pad={9} title="Contacts"/><Row pad={9} selected title="Outreach"/><Row pad={9} title="Reports"/>
 </div>
}
const face=(name:string,color:string,size=28)=><Avatar size={size} name={name} tone="ios" style={{color:'#09090c',background:color,fontSize:size===28?11:10,fontWeight:650}}/>
function Profile({s,row,focus=false,small,park=false}:{s:S,row:string[],focus?:boolean,small:boolean,park?:boolean}){
 const [name,desc,value,stage,owner,color]=row
 return <div className="os-line" data-hero={focus||undefined}>
  <Row title={name} subtitle={desc} lead={face(name,color)} pad={12}/>
  {!small && <><span className="os-num">{value}</span><span className="os-badge" data-hot={focus||undefined}>{stage}</span></>}
  {focus ? <span className="os-button" data-cursor="pointer" data-target="owner" data-open={s.menu||undefined} data-ok={s.assigned||undefined}>
    <span>Assign <ChevronDown size={14}/></span>
    <span><Check size={14} strokeWidth={2.5}/> Nia</span>
   </span>: <span className="os-old" data-target={park?'rest':undefined}>{owner}</span>}
 </div>
}
export default function OsloDemo(){
 return <Stage<S> width={880} height={404} compact={{below:680,width:358,height:356}} className="os-film" theme="dark" fidelity="realistic" play="once" initial={initial} poster={poster} script={walkthrough} cursor={{at:rest,idle:1300,ripple:true}}>
 {(s,_,layout)=>{
 const small = layout==='compact'
 return <Window className="os-window" title={small?undefined:"Hyperliquid · Fictional example"} sidebarWidth={180} sidebar={small?undefined:<Rail/>}>
  <div className="os-viewport">
   <div className="os-heading">Outreach</div>
   <div className="os-filters"><span>Everyone</span><span>Users</span><span>Prospects</span>{!small && <span>Needs a follow-up</span>}</div>
   <div className="os-grid">
    <div className="os-labels"><span>Name</span>{!small&&<><span>Value</span><span>Stage</span></>}<span>Owner</span></div>
    <Collapse open={s.arrival} reveal="drop"><Profile s={s} focus small={small} row={['Lyra Delta','First trade · just now','$132K','Activated','','#8ebaff']}/></Collapse>
    <div className="os-previous" data-pushed={s.arrival||undefined}>{entries.map((r,i)=><Profile s={s} row={r} key={r[0]} small={small} park={i===1}/>)}</div>
    <Popover show={s.menu} className="os-owners" origin="top right">
      <Menu targets={['you','nia','remy']} items={['You','Nia','Remy'].map((n,i)=><span className="os-choice" key={n}>{face(n,['#ffda66','#b4aafa','#a8c6ff'][i],20)}{n}</span>)}/>
    </Popover>
   </div>
  </div>
 </Window>
 }}
 </Stage>
}
