import { lab } from "@/data/lab";
import { getDigests } from "@/lib/digest";
import { SectionHeading } from "./SectionHeading";
import { StatBlock } from "./StatBlock";
import { LabDiagram } from "./LabDiagram";
import { DigestFeed } from "./DigestFeed";
import { BrandIcon } from "./icons/BrandIcon";
import { LabRepoLink } from "./LabRepoLink";
import styles from "./Lab.module.css";

export async function Lab() {
  const { digests, status } = await getDigests();

  return (
    <section id="lab" className="section">
      <div className="container">
        <SectionHeading index="05" title="Lab" />

        <div className={styles.header}>
          <h3 className={styles.project}>{lab.project}</h3>
          <p className={styles.tagline}>{lab.tagline}</p>
        </div>

        <p className={styles.narrative}>{lab.narrative}</p>

        <div className={styles.stats}>
          {lab.stats.map((stat) => (
            <StatBlock
              key={stat.label}
              value={stat.value}
              label={stat.label}
              variant="bracket"
            />
          ))}
        </div>

        <LabDiagram />

        <DigestFeed digests={digests} status={status} />

        <div className={styles.footer}>
          <ul className={styles.stack}>
            {lab.stack.map((item) => (
              <li key={item.label}>
                {item.icon && (
                  <BrandIcon icon={item.icon} className={styles.stackIcon} />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
          <LabRepoLink href={lab.repoUrl} />
        </div>
      </div>
    </section>
  );
}
