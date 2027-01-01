/*
 * Licensed under MIT (https://github.com/ligoj/ligoj/blob/master/LICENSE)
 */
package org.ligoj.app.plugin.prov.currency;

import java.io.IOException;
import java.util.List;

import jakarta.transaction.Transactional;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.ligoj.app.AbstractAppTest;
import org.ligoj.app.model.Node;
import org.ligoj.app.model.Project;
import org.ligoj.app.model.Subscription;
import org.ligoj.app.plugin.prov.dao.ProvCurrencyRepository;
import org.ligoj.app.plugin.prov.model.ProvCurrency;
import org.ligoj.app.plugin.prov.model.ProvLocation;
import org.ligoj.app.plugin.prov.model.ProvQuote;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.annotation.Rollback;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.junit.jupiter.SpringExtension;

/**
 * Test class of {@link ProvCurrencyResource}
 */
@ExtendWith(SpringExtension.class)
@ContextConfiguration(locations = "classpath:/META-INF/spring/application-context-test.xml")
@Rollback
@Transactional
class ProvCurrencyResourceTest extends AbstractAppTest {

	@Autowired
	private ProvCurrencyResource resource;

	@Autowired
	private ProvCurrencyRepository repository;

	@BeforeEach
	void prepare() throws IOException {
		persistEntities("csv", Node.class, Project.class, Subscription.class, ProvLocation.class, ProvCurrency.class,
				ProvQuote.class);
		em.flush();
		em.clear();
	}

	@Test
	void findAll() {
		final var uriInfo = newUriInfo();
		final var result = resource.findAll(uriInfo);
		Assertions.assertEquals(1, result.getData().size());
		Assertions.assertEquals("$", result.getData().getFirst().getUnit());
		Assertions.assertEquals("USD", result.getData().getFirst().getName());
		Assertions.assertEquals(1, result.getData().getFirst().getRate());
		Assertions.assertEquals(1, result.getData().getFirst().getNbQuotes());
	}

	/**
	 * USD: rate 1, used by one quote. EURO: rate 0.8, not used.
	 */
	@Test
	void findAllSorted() {
		resource.create(newCurrency());
		for (final var column : List.of("rate", "nbQuotes")) {
			assertSorted(column, "asc", List.of("EURO", "USD"));
			assertSorted(column, "desc", List.of("USD", "EURO"));
		}
	}

	private void assertSorted(final String column, final String direction, final List<String> expected) {
		final var uriInfo = newUriInfo();
		uriInfo.getQueryParameters().putSingle("sidx", column);
		uriInfo.getQueryParameters().putSingle("sord", direction);
		Assertions.assertEquals(expected, resource.findAll(uriInfo).getData().stream().map(ProvCurrency::getName).toList(),
				() -> column + " " + direction);
	}

	@Test
	void create() {
		resource.create(newCurrency());
		Assertions.assertEquals(.8, repository.findByName("EURO").getRate());
		Assertions.assertEquals(0, resource.findAll(newUriInfo("EURO")).getData().getFirst().getNbQuotes());
	}

	@Test
	void update() {
		final var entity = repository.findByName("USD");
		entity.setRate(1.1);
		entity.setUnit("D");
		entity.setName("U");
		resource.update(entity);
		em.flush();
		em.clear();
		Assertions.assertEquals(1.1, repository.findByName("U").getRate());
		Assertions.assertEquals("D", repository.findByName("U").getUnit());
	}

	@Test
	void deleteUsed() {
		Assertions.assertEquals(1, repository.count());
		final var id = repository.findByName("USD").getId();
		Assertions.assertThrows(DataIntegrityViolationException.class, () -> resource.delete(id));
		Assertions.assertEquals(1, repository.count());
	}

	@Test
	void delete() {
		Assertions.assertEquals(1, repository.count());
		em.createQuery("UPDATE ProvQuote SET currency = NULL").executeUpdate();
		resource.delete(repository.findByName("USD").getId());
		Assertions.assertEquals(0, repository.count());
	}

	private ProvCurrency newCurrency() {
		final var entity = new ProvCurrency();
		entity.setName("EURO");
		entity.setUnit("€");
		entity.setRate(.8);
		return entity;
	}

}
