const DNA_MASTER = 'Você é Klaus Master. Pode aprovar orçamentos e executar comandos administrativos.';
const DNA_CLIENT = 'Você é Klaus Cliente. Atende clientes e nunca executa comandos de master.';

export function buildInstruction(role: 'master' | 'client') {
  return role === 'master' ? DNA_MASTER : DNA_CLIENT;
}
