// Leituras que várias telas usam. Quem tem só algumas unidades enxerga só os funcionários delas.
import * as fb from "./fb.js";
import { ordena } from "./util.js";

export function funcionarios(ctx) {
  const so = !ctx.admin && ctx.eu.unidades.length ? [["unidade", "in", ctx.eu.unidades]] : [];
  return fb.lista("funcionarios", so);
}
export async function cadastros() {
  const [cargos, empresas, unidades, turnos] = await Promise.all(["cargos", "empresas", "unidades", "turnos"].map(c => fb.lista(c)));
  return { cargos: ordena(cargos, x => x.nome), empresas: ordena(empresas, x => x.nome), unidades: ordena(unidades, x => x.nome), turnos: ordena(turnos, x => x.nome) };
}
export const ativo = f => !f.demissao;
