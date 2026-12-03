/**
 * Moteur de calcul monétaire en centimes (Int)
 * Garantit 0 erreur d'arrondi en virgule flottante sur toute la plateforme.
 */

export const LIVRET_A_LEGAL_CAP_CENTS = 2295000; // Plafond légal de versement : 22 950,00 €

/**
 * Convertit un montant saisi en euros (nombre ou chaîne "250,50") en centimes entiers (25050).
 */
export function eurosToCents(amountInput: number | string): number {
  if (typeof amountInput === "number") {
    return Math.round(amountInput * 100);
  }
  const normalized = amountInput.trim().replace(/\s/g, "").replace(",", ".");
  const parsed = Number.parseFloat(normalized);
  if (Number.isNaN(parsed)) {
    throw new Error(`Montant invalide : ${amountInput}`);
  }
  return Math.round(parsed * 100);
}

/**
 * Convertit des centimes entiers (25050) en nombre décimal d'euros (250.5).
 */
export function centsToEuros(cents: number): number {
  return cents / 100;
}

/**
 * Formate un montant en centimes en devise lisible (ex: "2 500,50 €").
 */
export function formatCents(
  cents: number,
  currency = "EUR",
  locale = "fr-FR"
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/**
 * Convertit des points de base (ex: 350) en pourcentage affichable (ex: "3,50 %").
 */
export function formatBpsRate(bps: number, locale = "fr-FR"): string {
  return (
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(bps / 100) + " %"
  );
}

export interface YearlySavingsPoint {
  year: number;
  totalContributedCents: number; // Capital de départ + versements cumulés
  interestEarnedCents: number;   // Intérêts cumulés théoriques
  estimatedBalanceCents: number; // Capital total estimé en fin d'année
  capReached: boolean;           // Indique si le plafond légal de versement a été atteint
}

/**
 * Simulateur de projection d'épargne sur plusieurs années (Rubrique 7).
 * - Pour le Livret A : applique la capitalisation annuelle par quinzaines (24 quinzaines/an)
 *   et bloque les nouveaux versements une fois le plafond légal de 22 950 € atteint
 *   (les intérêts capitalisés peuvent quant à eux dépasser le plafond légal, conformément à la loi).
 */
export function simulateSavingsProjection(params: {
  initialCapitalCents: number;
  annualRateBps: number; // ex: 350 pour 3,5 %
  durationYears: number;
  monthlyContributionCents: number;
  isLivretAMode?: boolean;
}): YearlySavingsPoint[] {
  const {
    initialCapitalCents,
    annualRateBps,
    durationYears,
    monthlyContributionCents,
    isLivretAMode = false,
  } = params;

  const annualRate = annualRateBps / 10000;
  const results: YearlySavingsPoint[] = [];

  let currentCapitalCents = initialCapitalCents;
  let totalContributedCents = initialCapitalCents;
  let capReached =
    isLivretAMode && totalContributedCents >= LIVRET_A_LEGAL_CAP_CENTS;

  for (let year = 1; year <= durationYears; year++) {
    let yearlyInterestCents = 0;

    // Intérêts produits sur le capital présent au 1er janvier (24 quinzaines complètes)
    yearlyInterestCents += Math.round(currentCapitalCents * annualRate);

    // Versements mensuels (12 mois)
    for (let month = 1; month <= 12; month++) {
      let depositCents = monthlyContributionCents;

      if (isLivretAMode && depositCents > 0) {
        const remainingRoom = Math.max(
          0,
          LIVRET_A_LEGAL_CAP_CENTS - totalContributedCents
        );
        if (depositCents >= remainingRoom) {
          depositCents = remainingRoom;
          capReached = true;
        }
      }

      if (depositCents > 0) {
        currentCapitalCents += depositCents;
        totalContributedCents += depositCents;

        // Règle des quinzaines : un versement effectué en début de mois m
        // produit des intérêts sur (12 - m) * 2 + 1 quinzaines en moyenne sur l'année
        const remainingFortnights = (12 - month) * 2 + 1;
        yearlyInterestCents += Math.round(
          depositCents * annualRate * (remainingFortnights / 24)
        );
      }
    }

    // Capitalisation des intérêts au 31 décembre
    currentCapitalCents += yearlyInterestCents;

    results.push({
      year,
      totalContributedCents,
      interestEarnedCents: currentCapitalCents - totalContributedCents,
      estimatedBalanceCents: currentCapitalCents,
      capReached,
    });
  }

  return results;
}