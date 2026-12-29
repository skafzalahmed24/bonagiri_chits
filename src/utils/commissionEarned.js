/**
 * What the company earned on one auction (tester sheet row 111, answered 29 Dec 2026: a chit of 1,20,000 with a member
 * payout of 1,00,000 earns the company the whole 20,000).
 *
 * A fixed chit has no bidding and no dividend, and its auction row stores no commission, so its earning is the chit
 * amount less the member's payout. On an open auction part of the discount goes to the members as dividend, so the
 * commission saved with the auction is used as it is. A month the company takes itself has no member payout.
 */
const num = (v) => parseFloat(v) || 0;
const round2 = (n) => parseFloat(n.toFixed(2));

// The group's amount first: older auctions of fixed chits hold the payout in their own chit_amount.
const chitValueOf = (auction, group) => num(group && group.chit_amount) || num(auction.chit_amount);

const commissionEarned = (auction, group) => {
  const payout = num(auction.bid_payable);
  if (group && group.scheme_configuration_id && auction.bidder_id && payout > 0) {
    return round2(Math.max(0, chitValueOf(auction, group) - payout));
  }
  return round2(num(auction.company_commission));
};

module.exports = { commissionEarned, chitValueOf };
