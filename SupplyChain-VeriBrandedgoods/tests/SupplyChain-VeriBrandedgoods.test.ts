import { describe, it, expect, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

const accounts = simnet.getAccounts();
const deployer = accounts.get('deployer')!;
const manufacturer1 = accounts.get('wallet_1')!;
const verifier1 = accounts.get('wallet_2')!;
const distributor1 = accounts.get('wallet_3')!;

describe('Supply Chain Verification Contract', () => {
  
  describe('Manufacturer Registration', () => {
    it('should allow owner to register a manufacturer', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should prevent non-owner from registering manufacturer', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Adidas')],
        manufacturer1
      );
      expect(result).toBeErr(Cl.uint(100)); // err-owner-only
    });

    it('should retrieve registered manufacturer info', () => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Puma')],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'get-manufacturer',
        [Cl.principal(deployer)],
        deployer
      );
      
      expect(result).toBeSome();
    });
  });

  describe('Verifier Management', () => {
    it('should add authorized verifier', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'add-verifier',
        [Cl.principal(verifier1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should check verifier status', () => {
      simnet.callPublicFn(
        'supply-chain',
        'add-verifier',
        [Cl.principal(verifier1)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'is-authorized-verifier',
        [Cl.principal(verifier1)],
        deployer
      );
      
      expect(result).toBeBool(true);
    });

    it('should remove verifier authorization', () => {
      simnet.callPublicFn(
        'supply-chain',
        'add-verifier',
        [Cl.principal(verifier1)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        'supply-chain',
        'remove-verifier',
        [Cl.principal(verifier1)],
        deployer
      );
      
      expect(result).toBeOk(Cl.bool(false));
    });
  });

  describe('Product Creation', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
    });

    it('should create a new product', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-001'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Max 2024'),
          Cl.stringAscii('BATCH-2024-001')
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it('should prevent non-manufacturer from creating product', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('FAKE-001'),
          Cl.stringAscii('Fake Brand'),
          Cl.stringAscii('Fake Product'),
          Cl.stringAscii('BATCH-FAKE')
        ],
        manufacturer1
      );
      expect(result).toBeErr(Cl.uint(101)); // err-not-authorized
    });

    it('should retrieve product details', () => {
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-002'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Force 1'),
          Cl.stringAscii('BATCH-2024-002')
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'get-product',
        [Cl.uint(1)],
        deployer
      );
      
      expect(result).toBeSome();
    });

    it('should increment product counter', () => {
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-001'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Product 1'),
          Cl.stringAscii('BATCH-001')
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'get-product-counter',
        [],
        deployer
      );
      
      expect(result).toBeUint(1);
    });
  });

  describe('Product Status Updates', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-003'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Jordan'),
          Cl.stringAscii('BATCH-2024-003')
        ],
        deployer
      );
    });

    it('should update product status by manufacturer', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'update-status',
        [
          Cl.uint(1),
          Cl.uint(2), // status-quality-checked
          Cl.stringAscii('Factory QC'),
          Cl.stringAscii('Quality check passed')
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should prevent unauthorized status update', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'update-status',
        [
          Cl.uint(1),
          Cl.uint(3),
          Cl.stringAscii('Unknown'),
          Cl.stringAscii('Unauthorized attempt')
        ],
        manufacturer1
      );
      expect(result).toBeErr(Cl.uint(101)); // err-not-authorized
    });

    it('should reject invalid status code', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'update-status',
        [
          Cl.uint(1),
          Cl.uint(99), // invalid status
          Cl.stringAscii('Factory'),
          Cl.stringAscii('Invalid status')
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(104)); // err-invalid-status
    });
  });

  describe('Product Transfer', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-004'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Max'),
          Cl.stringAscii('BATCH-2024-004')
        ],
        deployer
      );
    });

    it('should transfer product to new holder', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'transfer-product',
        [
          Cl.uint(1),
          Cl.principal(distributor1),
          Cl.stringAscii('Distribution Center'),
          Cl.stringAscii('Transferred to distributor')
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should prevent unauthorized transfer', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'transfer-product',
        [
          Cl.uint(1),
          Cl.principal(distributor1),
          Cl.stringAscii('Unknown'),
          Cl.stringAscii('Unauthorized transfer')
        ],
        manufacturer1
      );
      expect(result).toBeErr(Cl.uint(101)); // err-not-authorized
    });
  });

  describe('Quality Check', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'add-verifier',
        [Cl.principal(verifier1)],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-005'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Zoom'),
          Cl.stringAscii('BATCH-2024-005')
        ],
        deployer
      );
    });

    it('should pass quality check', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'quality-check',
        [
          Cl.uint(1),
          Cl.bool(true),
          Cl.stringAscii('QC Lab'),
          Cl.stringAscii('All quality standards met')
        ],
        verifier1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should fail quality check', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'quality-check',
        [
          Cl.uint(1),
          Cl.bool(false),
          Cl.stringAscii('QC Lab'),
          Cl.stringAscii('Quality standards not met')
        ],
        verifier1
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe('Authenticity Verification', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'add-verifier',
        [Cl.principal(verifier1)],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-006'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Max 90'),
          Cl.stringAscii('BATCH-2024-006')
        ],
        deployer
      );
    });

    it('should verify product as authentic', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'verify-authenticity',
        [
          Cl.uint(1),
          Cl.bool(true),
          Cl.stringAscii('Customs'),
          Cl.stringAscii('Verified authentic')
        ],
        verifier1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should mark product as counterfeit', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'verify-authenticity',
        [
          Cl.uint(1),
          Cl.bool(false),
          Cl.stringAscii('Customs'),
          Cl.stringAscii('Counterfeit detected')
        ],
        verifier1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it('should prevent non-verifier from verifying', () => {
      const { result } = simnet.callPublicFn(
        'supply-chain',
        'verify-authenticity',
        [
          Cl.uint(1),
          Cl.bool(true),
          Cl.stringAscii('Unknown'),
          Cl.stringAscii('Unauthorized verification')
        ],
        manufacturer1
      );
      expect(result).toBeErr(Cl.uint(101)); // err-not-authorized
    });
  });

  describe('Product History', () => {
    beforeEach(() => {
      simnet.callPublicFn(
        'supply-chain',
        'register-manufacturer',
        [Cl.stringAscii('Nike Inc')],
        deployer
      );
      simnet.callPublicFn(
        'supply-chain',
        'create-product',
        [
          Cl.stringAscii('NK-AIR-007'),
          Cl.stringAscii('Nike'),
          Cl.stringAscii('Air Max Plus'),
          Cl.stringAscii('BATCH-2024-007')
        ],
        deployer
      );
    });

    it('should retrieve product history entry', () => {
      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'get-product-history-entry',
        [Cl.uint(1), Cl.uint(1)], // product-id, sequence
        deployer
      );
      
      expect(result).toBeSome();
    });

    it('should record multiple history entries', () => {
      simnet.callPublicFn(
        'supply-chain',
        'update-status',
        [
          Cl.uint(1),
          Cl.uint(2),
          Cl.stringAscii('Factory'),
          Cl.stringAscii('QC passed')
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        'supply-chain',
        'get-product-history-entry',
        [Cl.uint(1), Cl.uint(2)],
        deployer
      );
      
      expect(result).toBeSome();
    });
  });
});