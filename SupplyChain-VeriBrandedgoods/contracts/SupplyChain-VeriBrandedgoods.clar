;; Supply Chain Verification for Branded Goods
;; A decentralized system for tracking and verifying authentic branded products

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-authorized (err u101))
(define-constant err-product-exists (err u102))
(define-constant err-product-not-found (err u103))
(define-constant err-invalid-status (err u104))
(define-constant err-manufacturer-exists (err u105))
(define-constant err-manufacturer-not-found (err u106))
(define-constant err-already-verified (err u107))
(define-constant err-invalid-transition (err u108))

;; Product status codes
(define-constant status-manufactured u1)
(define-constant status-quality-checked u2)
(define-constant status-in-transit u3)
(define-constant status-delivered u4)
(define-constant status-verified u5)
(define-constant status-counterfeit u6)

;; Data Variables
(define-data-var product-counter uint u0)
(define-data-var transaction-counter uint u0)

;; Data Maps
(define-map manufacturers
    principal
    {
        name: (string-ascii 100),
        registered-at: uint,
        is-active: bool,
        total-products: uint
    }
)

(define-map products
    uint ;; product-id
    {
        product-code: (string-ascii 50),
        manufacturer: principal,
        brand-name: (string-ascii 100),
        product-name: (string-ascii 200),
        batch-number: (string-ascii 50),
        manufacturing-date: uint,
        status: uint,
        current-holder: principal,
        is-authentic: bool
    }
)

(define-map product-history
    {product-id: uint, sequence: uint}
    {
        action: (string-ascii 50),
        actor: principal,
        timestamp: uint,
        location: (string-ascii 100),
        notes: (string-ascii 500)
    }
)

(define-map product-sequence-counter
    uint ;; product-id
    uint ;; sequence number
)

(define-map authorized-verifiers
    principal
    bool
)

;; Private Functions
(define-private (increment-counter)
    (begin
        (var-set transaction-counter (+ (var-get transaction-counter) u1))
        (var-get transaction-counter)
    )
)

(define-private (get-next-product-id)
    (begin
        (var-set product-counter (+ (var-get product-counter) u1))
        (var-get product-counter)
    )
)

(define-private (get-next-sequence (product-id uint))
    (let
        (
            (current-seq (default-to u0 (map-get? product-sequence-counter product-id)))
            (next-seq (+ current-seq u1))
        )
        (map-set product-sequence-counter product-id next-seq)
        next-seq
    )
)

;; Read-only Functions
(define-read-only (get-manufacturer (manufacturer principal))
    (map-get? manufacturers manufacturer)
)

(define-read-only (get-product (product-id uint))
    (map-get? products product-id)
)

(define-read-only (get-product-history-entry (product-id uint) (sequence uint))
    (map-get? product-history {product-id: product-id, sequence: sequence})
)

(define-read-only (is-manufacturer (address principal))
    (match (map-get? manufacturers address)
        manufacturer (get is-active manufacturer)
        false
    )
)

(define-read-only (is-authorized-verifier (address principal))
    (default-to false (map-get? authorized-verifiers address))
)

(define-read-only (get-product-counter)
    (var-get product-counter)
)

(define-read-only (get-transaction-counter)
    (var-get transaction-counter)
)

;; Public Functions

;; Register a new manufacturer
(define-public (register-manufacturer (name (string-ascii 100)))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (asserts! (is-none (map-get? manufacturers tx-sender)) err-manufacturer-exists)
        (ok (map-set manufacturers tx-sender
            {
                name: name,
                registered-at: (increment-counter),
                is-active: true,
                total-products: u0
            }
        ))
    )
)

;; Add authorized verifier (quality control, customs, etc.)
(define-public (add-verifier (verifier principal))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (ok (map-set authorized-verifiers verifier true))
    )
)

;; Remove verifier authorization
(define-public (remove-verifier (verifier principal))
    (begin
        (asserts! (is-eq tx-sender contract-owner) err-owner-only)
        (ok (map-set authorized-verifiers verifier false))
    )
)

;; Create a new product
(define-public (create-product 
    (product-code (string-ascii 50))
    (brand-name (string-ascii 100))
    (product-name (string-ascii 200))
    (batch-number (string-ascii 50)))
    (let
        (
            (product-id (get-next-product-id))
            (timestamp (increment-counter))
        )
        (asserts! (is-manufacturer tx-sender) err-not-authorized)
        (map-set products product-id
            {
                product-code: product-code,
                manufacturer: tx-sender,
                brand-name: brand-name,
                product-name: product-name,
                batch-number: batch-number,
                manufacturing-date: timestamp,
                status: status-manufactured,
                current-holder: tx-sender,
                is-authentic: true
            }
        )
        (map-set product-history 
            {product-id: product-id, sequence: (get-next-sequence product-id)}
            {
                action: "MANUFACTURED",
                actor: tx-sender,
                timestamp: timestamp,
                location: "Factory",
                notes: "Product created and registered"
            }
        )
        (match (map-get? manufacturers tx-sender)
            manufacturer (map-set manufacturers tx-sender
                (merge manufacturer {total-products: (+ (get total-products manufacturer) u1)}))
            false
        )
        (ok product-id)
    )
)

;; Update product status
(define-public (update-status 
    (product-id uint)
    (new-status uint)
    (location (string-ascii 100))
    (notes (string-ascii 500)))
    (let
        (
            (product (unwrap! (map-get? products product-id) err-product-not-found))
            (timestamp (increment-counter))
        )
        (asserts! 
            (or 
                (is-eq tx-sender (get manufacturer product))
                (is-eq tx-sender (get current-holder product))
                (is-authorized-verifier tx-sender)
            ) 
            err-not-authorized
        )
        (asserts! 
            (and (>= new-status status-manufactured) (<= new-status status-counterfeit))
            err-invalid-status
        )
        (map-set products product-id
            (merge product {status: new-status})
        )
        (map-set product-history 
            {product-id: product-id, sequence: (get-next-sequence product-id)}
            {
                action: (if (is-eq new-status status-quality-checked) "QUALITY_CHECKED"
                        (if (is-eq new-status status-in-transit) "IN_TRANSIT"
                        (if (is-eq new-status status-delivered) "DELIVERED"
                        (if (is-eq new-status status-verified) "VERIFIED"
                        (if (is-eq new-status status-counterfeit) "COUNTERFEIT" "STATUS_UPDATE"))))),
                actor: tx-sender,
                timestamp: timestamp,
                location: location,
                notes: notes
            }
        )
        (ok true)
    )
)

;; Transfer product custody
(define-public (transfer-product 
    (product-id uint)
    (new-holder principal)
    (location (string-ascii 100))
    (notes (string-ascii 500)))
    (let
        (
            (product (unwrap! (map-get? products product-id) err-product-not-found))
            (timestamp (increment-counter))
        )
        (asserts! (is-eq tx-sender (get current-holder product)) err-not-authorized)
        (map-set products product-id
            (merge product {current-holder: new-holder})
        )
        (map-set product-history 
            {product-id: product-id, sequence: (get-next-sequence product-id)}
            {
                action: "TRANSFERRED",
                actor: tx-sender,
                timestamp: timestamp,
                location: location,
                notes: notes
            }
        )
        (ok true)
    )
)

;; Verify product authenticity
(define-public (verify-authenticity 
    (product-id uint)
    (is-authentic bool)
    (location (string-ascii 100))
    (notes (string-ascii 500)))
    (let
        (
            (product (unwrap! (map-get? products product-id) err-product-not-found))
            (timestamp (increment-counter))
        )
        (asserts! (is-authorized-verifier tx-sender) err-not-authorized)
        (map-set products product-id
            (merge product {
                is-authentic: is-authentic,
                status: (if is-authentic status-verified status-counterfeit)
            })
        )
        (map-set product-history 
            {product-id: product-id, sequence: (get-next-sequence product-id)}
            {
                action: (if is-authentic "VERIFIED_AUTHENTIC" "MARKED_COUNTERFEIT"),
                actor: tx-sender,
                timestamp: timestamp,
                location: location,
                notes: notes
            }
        )
        (ok true)
    )
)

;; Quality check
(define-public (quality-check 
    (product-id uint)
    (passed bool)
    (location (string-ascii 100))
    (notes (string-ascii 500)))
    (let
        (
            (product (unwrap! (map-get? products product-id) err-product-not-found))
            (timestamp (increment-counter))
        )
        (asserts! 
            (or 
                (is-authorized-verifier tx-sender)
                (is-eq tx-sender (get manufacturer product))
            ) 
            err-not-authorized
        )
        (if passed
            (map-set products product-id
                (merge product {status: status-quality-checked})
            )
            (map-set products product-id
                (merge product {status: status-counterfeit, is-authentic: false})
            )
        )
        (map-set product-history 
            {product-id: product-id, sequence: (get-next-sequence product-id)}
            {
                action: (if passed "QUALITY_PASSED" "QUALITY_FAILED"),
                actor: tx-sender,
                timestamp: timestamp,
                location: location,
                notes: notes
            }
        )
        (ok true)
    )
)