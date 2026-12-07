import { getSupabase } from './auth.js';
export async function showRegistry(root, role){
  root.innerHTML='<section class="panel enroll"><h2>Novo rastreador</h2><form><label>Nome do equipamento<input name="label" required maxlength="64" placeholder="Ex. Fiorino de entregas"></label><label>IMEI ou número de série<input name="serial" required pattern="[A-Za-z0-9._\\-]{3,50}" placeholder="Identificador do fabricante"></label><label>Placa (opcional)<input name="plate" maxlength="12"></label><button class="button primary">Cadastrar rastreador</button></form><p role="status"></p><h2>' + (role === 'admin' ? 'Equipamentos cadastrados' : 'Equipamentos da minha conta') + '</h2><ul></ul></section>';
  const form=root.querySelector('form'), notice=root.querySelector('[role=status]'), list=root.querySelector('ul');
  const client = getSupabase();
  async function load(){
    if (client) {
      const { data, error } = await client.from('trackers').select('label,serial,plate').order('created_at', { ascending: false });
      if (error) throw Error('Não foi possível carregar os equipamentos.');
      display(data);
      return;
    }
    const response=await fetch('/api/trackers');
    if(!response.ok) throw Error('Não foi possível carregar os equipamentos.');
    const {trackers}=await response.json();
    display(trackers);
  }
  function display(trackers){
    list.replaceChildren();
    for(const row of trackers){
      const item=document.createElement('li');item.textContent=[row.label,row.serial,row.plate,'Aguardando primeiro sinal'].filter(Boolean).join(' · ');list.append(item);
    }
    if(!trackers.length)list.textContent='Nenhum equipamento cadastrado.';
  }
  form.onsubmit=async e=>{
    e.preventDefault();const button=form.querySelector('button');button.disabled=true;
    try{
      if (client) {
        const payload = Object.fromEntries(new FormData(form));
        const { error } = await client.from('trackers').insert({
          label: payload.label.trim(), serial: payload.serial.trim(), plate: payload.plate.trim().toUpperCase()
        });
        if (error) throw Error(error.code === '23505' ? 'Este identificador já está cadastrado na sua conta.' : 'Não foi possível salvar. Confira os campos.');
        form.reset();
        notice.textContent = 'Rastreador cadastrado.';
        await load();
        return;
      }
      const response=await fetch('/api/trackers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      if(!response.ok)throw Error((await response.json()).error||'Falha ao salvar.');
      form.reset();notice.textContent='Rastreador cadastrado.';await load();
    }catch(error){notice.textContent=error.message}finally{button.disabled=false}
  };
  try{await load()}catch(error){notice.textContent=error.message}
}
