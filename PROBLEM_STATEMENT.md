# S&H Industries · Problem and solution alignment

## The plant problem

Automotive production depends on parts arriving at the right plant, dock, and line before a shift needs them. When purchasing, carriers, gate staff, stores, and production rely on separate registers or calls, a shipment can be physically at the gate while inventory and the line still show a shortage. Managers learn about delays late, and teams cannot easily prove who handled a part or when stock changed.

## What ProdJi connects

ProdJi gives S&H Industries one traceable handoff from supplier purchase order to production-ready inventory:

1. Supply chain creates a purchase order with material, quantity, supplier, carrier, lot, ETA, and destination.
2. Stores records dispatch and gate arrival. The arrival is persisted and plant users receive a real-time notification.
3. Stores checks the delivered quantity and confirms receipt. The shipment, on-hand balance, inventory ledger, audit entry, and receipt notification update together.
4. Production managers see that material is available for the named plant destination and coordinate the vehicle build sequence.

The live demo uses a real API and authenticated Socket.IO events. The Guest walkthrough presents the same plant-wide flow read-only and identifies the owner at each handoff. The four operating roles remain available for the end-to-end demonstration.

## Evidence in the application

- The **Inbound flow** screen follows PO placed → in transit → at plant gate → received and stocked.
- The truck marker advances from the shipment's saved status; it is a workflow visualization, not GPS telemetry.
- The **Handoff guide** names the next owner and explains each team's responsibility.
- Arrival and receipt alerts appear in the plant notification feed.
- The inventory ledger links a receipt back to its shipment and lot.
- Production submission and supervisor review are separate; unverified output is not counted as verified production.
- Role and department checks are enforced by the API, not just hidden frontend buttons.

## Scope and limitations

The current demo uses a local JSON store for one API process. MongoDB Atlas, password-based employee authentication, a verified plant street address, carrier GPS, RFID, and production-grade multi-instance persistence require their respective credentials and integrations. The Google Maps link opens the Pune region for geographic context; it does not imply a verified site pin or live truck location.
