// Única camada que conversa com o Firebase. O resto do sistema só usa estas funções.
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, createUserWithEmailAndPassword }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where, writeBatch, runTransaction }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

export const configurado = () => !Object.values(firebaseConfig).some(v => String(v).includes("COLE_AQUI"));

let app, auth, db;
if (configurado()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

// ---- login ----
export const observaLogin = cb => onAuthStateChanged(auth, cb);
export const entrar = (email, senha) => signInWithEmailAndPassword(auth, email, senha);
export const sair = () => signOut(auth);
export const recuperarSenha = email => sendPasswordResetEmail(auth, email);

// Cria o login de outra pessoa sem derrubar a sessão do administrador (usa um app secundário).
export async function criarLogin(email, senha) {
  const sec = initializeApp(firebaseConfig, "sec" + Date.now());
  try {
    const a = getAuth(sec);
    const cred = await createUserWithEmailAndPassword(a, email, senha);
    await signOut(a);
    return cred.user.uid;
  } finally { await deleteApp(sec); }
}

// ---- dados ----
// filtros: [[campo, operador, valor], ...]
export async function lista(col, filtros = []) {
  const q = filtros.length ? query(collection(db, col), ...filtros.map(f => where(...f))) : collection(db, col);
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function pega(col, id) {
  const d = await getDoc(doc(db, col, String(id)));
  return d.exists() ? { id: d.id, ...d.data() } : null;
}
export const salva = (col, id, dados, mescla = true) => setDoc(doc(db, col, String(id)), dados, { merge: mescla });
export const remove = (col, id) => deleteDoc(doc(db, col, String(id)));
export const novoId = col => doc(collection(db, col)).id;
export async function adiciona(col, dados) { const id = novoId(col); await setDoc(doc(db, col, id), dados); return id; }
export async function removeVarios(col, ids) {
  for (let i = 0; i < ids.length; i += 400) { const b = writeBatch(db); ids.slice(i, i + 400).forEach(x => b.delete(doc(db, col, String(x)))); await b.commit(); }
}

// Grava muitos documentos de uma vez: ops = [{col, id, dados}]
export async function lote(ops, progresso = () => {}) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const o of ops.slice(i, i + 400)) o.mescla ? b.set(doc(db, o.col, String(o.id)), o.dados, { merge: true }) : b.set(doc(db, o.col, String(o.id)), o.dados);
    await b.commit();
    progresso(Math.min(i + 400, ops.length), ops.length);
  }
}

// Próximo número de funcionário (contador no banco; nunca repete um id que já existe).
export async function proximoId() {
  const ref = doc(db, "config", "contadores");
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    const n = await runTransaction(db, async t => {
      const s = await t.get(ref);
      const n = ((s.exists() && s.data().func) || 0) + 1;
      t.set(ref, { func: n }, { merge: true });
      return n;
    });
    try { if (!(await pega("funcionarios", n))) return String(n); } catch { /* sem permissão = já existe */ }
  }
  throw new Error("Não consegui gerar o número do funcionário.");
}
