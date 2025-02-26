import { ethers, getNamedAccounts } from "hardhat";
import { expect } from "chai";
import { ContractRunner } from "ethers";
import { Address } from "hardhat-deploy/types";
import { GovernorMock__factory, MocRC20 } from "../../typechain";
import { BURNER_ROLE, ERRORS, MINTER_ROLE, deployAndInitTC, timedDescribe } from "../helpers/utils";

timedDescribe("Feature: Moc Tokens Role Access restrictions", () => {
  let token: MocRC20;
  let deployer: Address, alice: Address, roleAdmin: Address;
  let aliceSigner: ContractRunner;
  describe("GIVEN there is a MocRC20", () => {
    before(async () => {
      ({ alice, deployer, otherUser: roleAdmin } = await getNamedAccounts());
      const governorMockFactory = await ethers.getContractFactory("GovernorMock");
      const governorMockDeployment = await governorMockFactory.deploy();
      const governorMock = GovernorMock__factory.connect(
        governorMockDeployment.target.toString(),
        await ethers.getSigner(deployer),
      );
      // Makes sure that governance does not interfere
      await governorMock.setIsAuthorized(false);
      token = (
        await deployAndInitTC({ adminAddress: roleAdmin, governorAddress: governorMock.target.toString() })
      ).connect(await ethers.getSigner(roleAdmin));
      aliceSigner = await ethers.getSigner(alice);
    });
    describe("WHEN a BURNER Role address invokes mint", () => {
      it("THEN it fails with the corresponding error", async () => {
        await token.revokeRole(MINTER_ROLE, alice);
        await token.grantRole(BURNER_ROLE, alice);
        await expect(token.connect(aliceSigner).mint(alice, 10)).to.be.revertedWith(
          `AccessControl: account ${alice.toLowerCase()} is missing role ${MINTER_ROLE}`,
        );
      });
    });
    describe("WHEN a MINTER Role address invokes burn", () => {
      it("THEN it fails with the corresponding error", async () => {
        await token.revokeRole(BURNER_ROLE, alice);
        await token.grantRole(MINTER_ROLE, alice);
        await expect(token.connect(aliceSigner).burn(alice, 10)).to.be.revertedWith(
          `AccessControl: account ${alice.toLowerCase()} is missing role ${BURNER_ROLE}`,
        );
      });
    });
    describe("WHEN deployer address invokes grantRole", () => {
      it("THEN it fails as it is not the roleAdmin", async () => {
        const deployerSigner = await ethers.getSigner(deployer);
        await expect(token.connect(deployerSigner).grantRole(MINTER_ROLE, deployer)).to.be.revertedWithCustomError(
          token,
          ERRORS.NOT_AUTH_CHANGER,
        );
      });
    });
  });
});
