import React from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import data from '@site/.generated/site-data.json';
import styles from './portal.module.css';

export default function Resources() {
  const pdfs = data.attachments.filter(({ name }) => name.toLowerCase().endsWith('.pdf'));
  return (
    <Layout title="Resources" description="Download the INOS architecture references and project planner QA report.">
      <main className={`${styles.wrap} ${styles.resources}`}>
        <Link to="/">Documentation home</Link>
        <h1>Resources</h1>
        <p>Architecture references and project planner QA material from the INOS repository.</p>
        <h2>PDF downloads</h2>
        <ul className={styles.records}>
          {pdfs.map(({ source, href, name }) => (
            <li key={source}>
              <a href={href} download>{name.replace(/\.pdf$/i, '').replace(/_/g, ' ')}</a>
              <span>PDF</span>
            </li>
          ))}
        </ul>
        {data.repositoryFiles.length > 0 && (
          <>
            <h2>Repository files</h2>
            <p>Project planner QA scripts are available in the source repository.</p>
            <ul className={styles.records}>
              {data.repositoryFiles.map(({ source, href }) => (
                <li key={source}><a href={href}>{source}</a></li>
              ))}
            </ul>
          </>
        )}
      </main>
    </Layout>
  );
}
