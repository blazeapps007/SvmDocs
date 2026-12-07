import React from "react";
import Layout from "@theme/Layout";
import Link from "@docusaurus/Link";
import styles from "./index.module.css";
import Card from "../components/Card";

const CARDS = [
  {
    to: "/protocol",
    title: "Protocol overview",
    body: "An EVM chain for the Steem blockchain: bridged STEEM, Steem names and accountable validators.",
  },
  {
    to: "/develop/smart-contracts",
    title: "Build a dApp",
    body: "Deploy Solidity contracts and call the bridge, name service and price feed.",
  },
  {
    to: "/develop/api",
    title: "APIs and endpoints",
    body: "EVM JSON-RPC, CometBFT RPC, Cosmos REST and gRPC endpoints for your application.",
  },
  {
    to: "/protocol/steemvmd-cli/single-node",
    title: "Run a local node",
    body: "Run steemvmd on your own machine and try SteemVM locally.",
  },
  {
    to: "/validate",
    title: "Become a validator",
    body: "Run a node with your Steem identity, attest the bridge and earn a share of fees.",
  },
  {
    to: "/protocol/security",
    title: "Security",
    body: "Read the security policy and learn how to report a vulnerability.",
  },
];

function Home() {
  return (
    <Layout title="Documentation" description="SteemVM documentation">
      <header className={styles.hero}>
        <div className="container">
          <p className={styles.eyebrow}>Documentation</p>
          <h1 className={styles.heroTitle}>SteemVM</h1>
          <p className={styles.heroSubtitle}>
            An EVM-compatible chain for the Steem blockchain. Guides and
            references for developers, validators and protocol contributors.
          </p>
          <div className={styles.heroActions}>
            <Link className="button button--primary button--lg" to="/develop">
              Get started
            </Link>
            <Link
              className="button button--secondary button--lg"
              to="/develop/api/networks"
            >
              Network details
            </Link>
          </div>
        </div>
      </header>
      <main className={styles.main}>
        <div className="container">
          <div className="row cards__container">
            {CARDS.map((c) => (
              <Card
                key={c.to}
                to={c.to}
                header={{ label: c.title }}
                body={{ label: c.body }}
              />
            ))}
          </div>
          <p className={styles.contribute}>
            SteemVM is open source.{" "}
            <Link to="https://github.com/blazeapps007/SteemVirtualMachine-EVM">
              Read the code, open issues and send pull requests on GitHub.
            </Link>
          </p>
        </div>
      </main>
    </Layout>
  );
}

export default Home;
