# ProdJi · S&H Industries

## The problem

Automotive plants depend on synchronized part supply and production takt. A steel coil can be dispatched, sit at the gate, wait for incoming inspection, and still be missing from the inventory count. When each team updates a different register, the press line sees a shortage after it has already lost time.

## The idea

ProdJi links the **purchase order, inbound truck, gate event, material receipt, inventory ledger, production destination, and vehicle build sequence** in one live operations view. The demo company is fictional S&H Industries; all vehicle programs and suppliers are sample records.

## Context-aware assistant

The overview checks the current role and live plant state, then recommends a permitted next step: the operator's assigned task, a supervisor's pending review, a stores team's gate receipt, or a supply-chain replenishment. It gives the reason and the named handoff instead of inventing a model score. The same data-driven rules are visible to judges and do not send employee or supplier records to an external model.

## Live demonstration

1. Enter as the S&H supply chain manager and open **Inbound flow**.
2. Select an in-transit load of DP780 automotive steel. The journey graphic shows supplier → carrier → S&H plant gate → stores receipt, with PO, lot, ETA, carrier, dock, quantity, and Press Shop destination.
3. Record arrival at the gate as the stores supervisor. ProdJi saves the event, sends a plant notification, and refreshes connected views over Socket.IO.
4. Confirm receipt. The shipment closes, on-hand stock increases by the received quantity, a receipt ledger row ties back to the PO/lot, and a second notification carries the updated stock value.
5. Open **Inventory** to trace the new receipt, or **Vehicle line** to see how parts support Press Shop, Body Shop, Paint, Powertrain, Final Assembly, and Quality release.

For an interactive receipt, the initial demo has a Clearview automotive glass delivery already checked in at Gate 1. Confirm its receipt to see stock rise from 88 to 208 sets, the receipt transaction appear, and the notification arrive. The reusable verifier also exercises a fresh PO through dispatch, gate arrival, and receipt, then resets demo data.

## Why it matters

- A load at the gate creates an actionable event before a team has to call around.
- Inventory increases only after a receipt is recorded; creating or dispatching a PO does not inflate stock.
- Duplicate receipts are rejected, so a retry cannot double-count a delivery.
- The receipt, stock increment, ledger row, audit entry, and stock notification are persisted together before the live event is broadcast.
- Roles match the plant: administration, supply chain and production managers, stores and line supervisors, operators.

## Technology and scale path

React/TypeScript/Vite delivers the responsive plant view. Express REST APIs enforce role and department permissions. Socket.IO pushes committed operational events to authenticated S&H organization rooms. A local JSON adapter makes the demonstration durable on one API instance today; MongoDB/Mongoose is the next storage step once connection details are provided. The receipt API is intentionally structured so a carrier webhook, yard-management system, RFID gate, or telematics provider can issue an arrival transition instead of an operator action.

## Honest demo boundary

Live notifications and record refresh are real within the running demo. Physical arrival is recorded by the stores team; there is no GPS/carrier or RFID integration yet. Seeded shift and vehicle-line quantities are illustrative operational data. MongoDB, password login and production multi-instance hosting are future integrations, not claimed as complete.
