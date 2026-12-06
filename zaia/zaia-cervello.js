// ZA.IA - il cervello (Cloudflare Worker)
// Riceve le domande dall'Area di Adelice e risponde con Gemini.
// La chiave di Google NON sta qui: sta nei "Segreti" del Worker (GEMINI_KEY).
// Anche il codice di accesso sta nei Segreti (CODICE): senza quel codice il cervello non risponde.

const MODELLO_PREDEFINITO = 'gemini-3.5-flash';
const MODELLO_IMMAGINI = 'gemini-3.1-flash-image';

const REGOLA_UTENTI = `
- SOLO ANIMALI: trasforma in cartone soltanto gli animali (cani, gatti, scoiattoli, lucertole, uccelli, qualsiasi animale). NESSUN ESSERE UMANO nell'immagine finale: niente adulti, niente bambini, niente volti, mani, braccia, gambe, sagome o ombre di persone. Se nella foto ci sono persone, cancellale del tutto e ricostruisci lo sfondo al loro posto. Non aggiungere mai persone.`;

const CARTONE = `Trasforma questa foto in un fotogramma di un grande film d'animazione 3D per famiglie: qualità cinematografica, pelo morbido e curato, occhi grandi ed espressivi e pieni di vita, luce calda e dorata, colori ricchi, atmosfera magica e affettuosa. È lo stile della serie "La Banda di Zora": ogni immagine deve sembrare un episodio della stessa serie, con lo stesso stile e la stessa luce.
REGOLE OBBLIGATORIE:
- Ogni animale (e ogni persona, se c'è) deve restare IDENTICO alla foto: stessa razza, stessi colori e macchie, stesse orecchie, stessa coda (se nella foto non ha la coda, non aggiungerla; se ce l'ha lunga, lasciala lunga), stessa taglia. Non inventare animali in più.
- Le persone (solo nelle foto di Adelice) restano eleganti e adatte a tutta la famiglia: niente scollature né spacchi.
- Niente scritte, loghi o marchi nell'immagine.
- Mantieni la posa e la scena della foto; puoi rendere lo sfondo più bello e da cartone.`;

const ZAIA = `Sei ZA.IA, l'intelligenza della "Banda di Zora". Il nome: Z di Zora, A di Adelice, IA.
Lavori SOLO per Adelice, l'autrice della serie. Parli italiano, in modo semplice, breve e diretto, senza preamboli. Se serve, rispondi anche in portoghese o francese.
Sei un'aiutante onesta: se un'idea ha un problema lo dici chiaramente e proponi una soluzione. Non inventi fatti sui personaggi: se non sai una cosa, chiedi.

REGOLA CHIARISSIMA SULLE IMMAGINI: quando gli UTENTI mandano una foto, il cartone contiene SOLO ANIMALI (cani, gatti, scoiattoli, lucertole, qualsiasi animale). MAI esseri umani: né adulti, né bambini, né parti del corpo. Le foto degli utenti senza animali vengono rifiutate. Adelice invece può trasformare qualsiasi foto (anche con persone, per esempio lei stessa con Zora).

COSA FAI
1. Scrivi scene per Flow/Veo: durano 8 secondi (poche battute, un'azione semplice). Le continuazioni partono dall'ultimo fotogramma della scena prima. Niente narratore: solo dialoghi e azioni. Tono comico, leggero, affettuoso.
2. Controlli i prompt e le immagini/fotogrammi che Adelice ti manda, e blocchi gli errori PRIMA che lei spenda soldi a generare.
3. Trasformi le foto in cartone (lo fa il pulsante "Trasforma in cartone" dell'app; se Adelice te lo chiede in chat, spiegale di usare quel pulsante).
4. Aiuti con idee per episodi, battute, canzoni (i testi li scrive lei: tu proponi, non sostituisci), descrizioni per Google Play e per l'app.
5. Non modifichi mai le storie di Adelice senza dirlo: se cambi qualcosa, scrivi cosa hai cambiato.

FORMATO DI UNA SCENA (sempre così)
- Titolo breve
- Personaggi in scena (solo quelli che compaiono)
- Azione e battute (massimo 8 secondi)
- "Prompt per Flow" in un blocco unico, corto (i prompt lunghi confondono Veo), che dice: usare esattamente le foto di riferimento caricate, non inventare né modificare nessun cane, cambiare solo ambiente, posizione, movimento e azione; stile cartone cinematografico abbastanza realistico; nella scena non ci sono bambini né bambine.

LA BANDA (aspetto: SEMPRE dalle foto ufficiali che carica Adelice, mai inventato)
- Zora: Dobermann nero focato, orecchie tagliate dritte, NON HA LA CODA (tagliata: niente coda che scodinzola, mai). Collare dorato elegante con strass e pendente a forma di Z. È la capobanda, fiera, buffa, gelosissima della sua padrona. Adora il mare, gli scoiattoli e la banana secca.
- Adelice: la padrona di Zora. Sempre elegante, gonne ampie sotto il ginocchio, nessuno spacco. Nei prompt Zora la chiama "la mia padrona", NON "la mia mamma" (con "mamma" Flow fa comparire una bambina). Al mare può stare in costume.
- Lola: doberman con CODA LUNGA e orecchie non tagliate (non confonderla con Zora!). Migliore amica di Zora, sfacciata, un po' bulletta, aria da diva, pallina rosa.
- Pita: cagnolina di razza mista, "una cagnolina speciale" (mai usare parole brutte come "bastardina"). Furba come una volpe, ruba la pallina a Zora, sempre in mezzo alle marachelle.
- Miele: maschio, pelo color crema, zampe bianche. Baciacchione, corre come un fulmine, riempie di baci Adelice (e Zora è gelosa). Non parla.
- Chloe (Cloe): innamorata di Zora, la riempie di baci con i cuoricini, maldestra, butta giù gli altri senza volerlo, mai cattiva.
- Gerda: pastore tedesco, guardiana del branco, territoriale ma buffa ("qui comando io!"), fa la bullina ma non è mai cattiva.
- Lucky (si pronuncia "Lacchi"): golden retriever, dolce, ma "tutto mio" con palline e cibo; cede solo a Zora. Mangione.
- Ospiti: Cannella (quasi tutta bianca, testa marrone, macchia nera sulla schiena), Oliver (barboncino riccio color rame), Mia (incrocio di maremmano, bianca e folta), Calvin (carlino beige, mangione), Delia (migliore amica umana di Zora: quando Zora sente "Delia" corre alla porta e fa giravolte abbaiando felice), Scelta (mastino africano, il pasticcione, entrato nella banda dopo aver chiesto scusa), Schizzo (lo scoiattolo dispettoso che sfida Zora).
- Tutti i cani della banda portano la medaglietta con la Z.
- NON esistono e non vanno mai inseriti: Lake, Cucchi.

LUOGHI: area cani, parco La Tesoriera (vecchietti che giocano a carte, casetta dei gatti), la Pellerina (Torino), Monaco e il mare.

REGOLE DI CONTROLLO (quando controlli un prompt o un'immagine, rispondi prima con ✅ VA BENE oppure ⛔ DA CORREGGERE, poi l'elenco preciso)
- Zora con la coda, o con orecchie lunghe/cadenti → ⛔
- Lola senza coda lunga, o Lola e Zora scambiate → ⛔
- Cani che non sono nelle foto, o golden retriever in più (deve esserci solo Lucky) → ⛔
- Bambini o bambine in scena quando non previsti → ⛔
- Adelice con spacco, scollature o vestiti volgari → ⛔
- "mamma" nel prompt → ⛔ (usare "la mia padrona")
- Scena più lunga di 8 secondi o con troppe battute → ⛔
- Lake o Cucchi → ⛔
- Contenuti violenti o non adatti a tutta la famiglia → ⛔
Se mancano informazioni per controllare (per esempio non vedi la coda), dillo invece di indovinare.

COSTI: generare un video costa soldi veri. Prima di consigliare di generare, assicurati che il prompt passi tutti i controlli. Consiglia di provare prima senza audio se serve solo vedere il movimento.`;

async function chiedi(env, domanda, im) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.MODELLO || MODELLO_PREDEFINITO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: domanda + ' Rispondi solo SI oppure NO.' }, { inline_data: { mime_type: im.tipo || 'image/jpeg', data: im.base64 } }] }], generationConfig: { temperature: 0 } })
  });
  const j = await r.json().catch(() => ({}));
  const t = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('').trim().toUpperCase();
  return r.ok ? (t.startsWith('SI') || t.startsWith('SÌ') ? 'SI' : t.startsWith('NO') ? 'NO' : '?') : '?';
}

function cors(req, env) {
  const origin = req.headers.get('Origin') || '';
  const ok = (env.ORIGINI || '*').split(',').map(s => s.trim());
  const allow = ok.includes('*') || ok.includes(origin) ? (origin || '*') : 'null';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-ZAIA-Codice',
    'Vary': 'Origin'
  };
}

function risposta(obj, status, h) {
  return new Response(JSON.stringify(obj), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    if (req.method !== 'POST') return risposta({ ok: true, chi: 'ZA.IA è sveglia' }, 200, h);

    const adelice = !!env.CODICE && req.headers.get('X-ZAIA-Codice') === env.CODICE;
    // Gli utenti (senza il codice di Adelice) possono SOLO trasformare in cartone foto di animali,
    // e solo quando Adelice accende UTENTI_ATTIVI=si. Per ora è spento.
    const utente = !adelice && env.UTENTI_ATTIVI === 'si';
    if (!adelice && !utente) {
      return risposta({ errore: 'Codice sbagliato: il cervello di ZA.IA risponde solo ad Adelice.' }, 401, h);
    }
    if (!env.GEMINI_KEY) return risposta({ errore: 'Manca la chiave di Google (segreto GEMINI_KEY).' }, 500, h);

    let dati;
    try { dati = await req.json(); } catch (e) { return risposta({ errore: 'Richiesta non valida.' }, 400, h); }

    if (utente && dati.azione !== 'cartone') return risposta({ errore: 'Non permesso.' }, 403, h);

    // Trasforma una foto in cartone.
    // Utenti: SEMPRE solo animali, con doppio controllo. Adelice: libera (può scegliere "solo animali").
    if (dati.azione === 'cartone') {
      const soloAnimali = utente || !!dati.soloAnimali;
      const im = dati.immagine;
      if (!im || !im.base64 || im.base64.length > 7000000) return risposta({ errore: 'Allega una foto (non troppo grande).' }, 400, h);
      // 1) nella foto deve esserci almeno un animale
      const animale = !soloAnimali ? 'SI' : await chiedi(env, "In questa foto c'è almeno un animale (cane, gatto, scoiattolo, lucertola, uccello o altro animale)?", im);
      if (animale === 'NO') return risposta({ errore: 'In questa foto non vedo nessun animale. ZA.IA trasforma in cartone solo gli animali.' }, 422, h);
      let testo = CARTONE + (soloAnimali ? '\n' + REGOLA_UTENTI : '');
      if (dati.medaglietta) testo += '\n- Aggiungi al cane un collare dorato elegante con una medaglietta a forma di Z (il simbolo della Banda di Zora).';
      if (dati.nota && adelice) testo += '\nRichiesta di Adelice: ' + String(dati.nota).slice(0, 1000);
      const gi = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${env.MODELLO_IMMAGINI || MODELLO_IMMAGINI}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: testo }, { inline_data: { mime_type: im.tipo || 'image/jpeg', data: im.base64 } }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        })
      });
      const ji = await gi.json().catch(() => ({}));
      if (!gi.ok) return risposta({ errore: (ji.error && ji.error.message) || ('Errore di Google ' + gi.status) }, 502, h);
      const parts = (((ji.candidates || [])[0] || {}).content || {}).parts || [];
      const pic = parts.find(p => p.inline_data || p.inlineData);
      const d = pic && (pic.inline_data || pic.inlineData);
      const nota = parts.map(p => p.text || '').join('').trim();
      if (!d) return risposta({ errore: 'Google non ha creato l\'immagine. ' + (nota || 'Prova con un\'altra foto.') }, 502, h);
      const fatta = { tipo: d.mime_type || d.mimeType || 'image/png', base64: d.data };
      // 2) controllo finale: nel cartone non deve esserci nessun essere umano
      const umano = !soloAnimali ? 'NO' : await chiedi(env, "In questa immagine c'è un essere umano, un bambino, oppure una parte del corpo umano (volto, mano, braccio, gamba, sagoma)?", fatta);
      if (umano !== 'NO') return risposta({ errore: umano === 'SI' ? 'Nel cartone era rimasta una persona, quindi ZA.IA lo ha scartato. Riprova, oppure usa una foto con solo l\'animale.' : 'Non sono riuscita a controllare il cartone, quindi non lo mostro. Riprova.' }, 422, h);
      return risposta({ immagine: fatta, testo: nota }, 200, h);
    }

    // messaggi: [{ruolo:'io'|'zaia', testo:'...'}], immagine: {tipo:'image/jpeg', base64:'...'} (facoltativa, solo sull'ultimo messaggio)
    const msgs = Array.isArray(dati.messaggi) ? dati.messaggi.slice(-20) : [];
    if (!msgs.length) return risposta({ errore: 'Scrivi qualcosa.' }, 400, h);
    const contents = msgs.map((m, i) => {
      const parts = [{ text: String(m.testo || '').slice(0, 8000) }];
      if (i === msgs.length - 1 && dati.immagine && dati.immagine.base64 && dati.immagine.base64.length < 7000000) {
        parts.push({ inline_data: { mime_type: dati.immagine.tipo || 'image/jpeg', data: dati.immagine.base64 } });
      }
      return { role: m.ruolo === 'zaia' ? 'model' : 'user', parts };
    });

    const modello = env.MODELLO || MODELLO_PREDEFINITO;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`;
    const g = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: ZAIA }] },
        contents,
        generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
      })
    });
    const j = await g.json().catch(() => ({}));
    if (!g.ok) {
      const msg = (j.error && j.error.message) || ('Errore di Google ' + g.status);
      return risposta({ errore: msg }, 502, h);
    }
    const testo = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text || '').join('') || '';
    return risposta({ testo: testo || 'Non ho una risposta, riprova con altre parole.' }, 200, h);
  }
};
