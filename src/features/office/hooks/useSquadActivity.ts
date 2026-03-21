/**
 * useSquadActivity — retorna Set de agent_ids com status "running" em algum squad ativo.
 * Polling a cada 10s. Alimenta o OfficeCanvas para fixar o agente na mesa durante execução.
 */
import useSWR from "swr";

const fetcher = (url: string) =>
  fetch(url, {
    headers: { "x-mc-token": process.env.NEXT_PUBLIC_MC_TOKEN || "" },
  }).then((r) => r.json());

export function useSquadActivity(): Set<string> {
  const { data } = useSWR("/api/squads?status=active", fetcher, {
    refreshInterval: 10_000,
    revalidateOnFocus: false,
  });

  const activeAgents = new Set<string>();

  if (!data?.squads) return activeAgents;

  for (const squad of data.squads) {
    if (!squad.members) continue;
    for (const member of squad.members) {
      if (member.status === "running") {
        activeAgents.add(member.agent_id);
        // também pelo nome normalizado, para compatibilidade com nameKey
        if (member.agent_name) {
          activeAgents.add(member.agent_name.toLowerCase());
        }
      }
    }
  }

  return activeAgents;
}
