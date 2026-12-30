import { api } from '../../api/client.js';
import { Failed, Loading, Page } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';

export function StatsPage() {
  const { data, error, reload } = useAsync(api.adminStats, 'stats');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const rows = [
    ['Mijozlar', data.users],
    ['Katalog buyurtmasi', data.orders],
    ['Hammom hisobi', data.projects],
    ['Yuborilgan PDF', data.pdfs],
    ['Arizalar', data.leads],
  ] as const;
  return (
    <Page title="Statistika">
      <div className="tiles">
        <div className="card">
          <table className="stats">
            <thead>
              <tr>
                <th />
                <th>7 kunda</th>
                <th>Jami</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, n]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{n.week}</td>
                  <td>{n.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className="group">
          <h2>Qayerdan kelgan</h2>
          <div className="card">
            <table className="stats">
              <thead>
                <tr>
                  <th>Manba</th>
                  <th>Mijoz</th>
                  <th>Katalog</th>
                  <th>Ariza</th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((s) => (
                  <tr key={s.source ?? ''}>
                    <th scope="row">{s.source ?? 'Havolasiz'}</th>
                    <td>{s.users}</td>
                    <td>{s.projects}</td>
                    <td>{s.leads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">
            Har bir videoga alohida havola bering: t.me/bot_nomi?start=video1. Bu yerda “video1” qatori chiqadi.
          </p>
        </section>
      </div>
    </Page>
  );
}
