import {useState} from 'react';
export default function App(){
const [team,setTeam]=useState('My Best XI');
return <div style={{padding:20,fontFamily:'Arial'}}>
<h1>{team}</h1>
<input value={team} onChange={e=>setTeam(e.target.value)} />
<p>Fantasy XI Generator - Ready for extension with flags, logos, formations and PNG export.</p>
<div style={{background:'#1f7a1f',height:500,borderRadius:12,color:'white',padding:20}}>4-3-3 Pitch</div>
</div>
}