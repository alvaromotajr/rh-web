// Leituras que várias telas usam. Quem tem só algumas unidades enxerga só os dados delas.
import * as fb from "./fb.js";
import { ordena } from "./util.js";

export const escopo = ctx => (!ctx.admin && ctx.eu.unidades.length ? [["unidade", "in", ctx.eu.unidades]] : []);
export const funcionarios = ctx => fb.lista("funcionarios", escopo(ctx));
export async function cadastros() {
  const [cargos, empresas, unidades, turnos] = await Promise.all(["cargos", "empresas", "unidades", "turnos"].map(c => fb.lista(c)));
  return { cargos: ordena(cargos, x => x.nome), empresas: ordena(empresas, x => x.nome), unidades: ordena(unidades, x => x.nome), turnos: ordena(turnos, x => x.nome) };
}
export const ativo = f => !f.demissao;
export const semRegistro = f => String(f.empresa || "").trim().toUpperCase() === "SEM REGISTRO";
export const rotuloFunc = f => f.matricula ? `${f.matricula} - ${f.nome}` : f.nome;

// Consulta de uma coleção respeitando as unidades do usuário (filtros extras opcionais).
export const consulta = (col, ctx, filtros = []) => fb.lista(col, [...escopo(ctx), ...filtros]);

// Tudo o que as conferências precisam saber de UMA pessoa.
export async function daPessoa(f, ctx) {
  const fid = ["func_id", "==", String(f.id)];
  const [faltas, extras, ferias, atestados, afast] = await Promise.all(
    ["faltas", "horas_extras", "ferias", "atestados", "afastamentos"].map(c => consulta(c, ctx, [fid]).catch(() => [])));
  return { p: { nome: f.nome, admissao: f.admissao, demissao: f.demissao }, faltas, extras, ferias, atestados, afast };
}
