import React from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import PortalSearch from '../components/PortalSearch';
import data from '@site/.generated/site-data.json';
import styles from './portal.module.css';

const shortcuts = [
  { label: 'Getting started', title: 'System architecture and local setup', to: '/platform/architecture-and-setup/' },
  { label: 'Platform overview', title: 'INOS module map', to: '/overview/' },
  { label: 'Developer documentation', title: 'Frontend and API', to: '/platform/frontend-and-api/' },
];

function Arrow() {
  return <span aria-hidden="true">↗</span>;
}

export default function Home() {
  return (
    <Layout description="Official INOS platform documentation and technical knowledge base." wrapperClassName="inos-portal">
      <main>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <h1>INOS Documentation</h1>
            <p>Find guides for project delivery, design, site operations, and the systems that connect them.</p>
            <PortalSearch className={styles.heroSearch} />
          </div>
        </section>

        <div className={styles.wrap}>
          <section className={styles.shortcuts} aria-label="Start reading">
            {shortcuts.map(({ label, title, to }) => (
              <Link key={to} to={to} className={styles.shortcut}>
                <span className={styles.shortcutLabel}>{label}</span>
                <strong>{title}</strong>
                <Arrow />
              </Link>
            ))}
          </section>

          <section className={styles.section} aria-labelledby="topics">
            <div className={styles.sectionHeader}>
              <Heading as="h2" id="topics">Browse topics</Heading>
              <span>{data.count} guides</span>
            </div>
            <div className={styles.grid}>
              {data.categories.map(({ name, title, summary, route, count }) => (
                <Link key={name} to={route} className={styles.card}>
                  <div className={styles.cardHeading}><h3>{title}</h3><Arrow /></div>
                  {summary && <p>{summary}</p>}
                  <span className={styles.guideCount}>{count} {count === 1 ? 'guide' : 'guides'}</span>
                </Link>
              ))}
            </div>
          </section>

          {data.recent.length > 0 && (
            <section className={styles.section} aria-labelledby="recent-title">
              <div className={styles.sectionHeader}><h2 id="recent-title">Recently updated</h2></div>
              <ul className={styles.records}>
                {data.recent.map(({ href, title, date }) => (
                  <li key={href}><Link to={href}>{title}</Link><time dateTime={date}>{date}</time></li>
                ))}
              </ul>
            </section>
          )}
          <footer className={styles.footer}>
            <span>INOS Documentation</span><Link to="/resources/">PDFs and repository resources <Arrow /></Link>
          </footer>
        </div>
      </main>
    </Layout>
  );
}
