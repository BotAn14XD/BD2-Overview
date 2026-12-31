---

description: Help shape future guides, tools, and improvements for the BD2 Tactical Compendium.
comments: false
image: assets/images/site-assets/banners/survey-banner.png
icon: material/poll
robots: noindex

---
![Survey](assets/images/site-assets/index-pc-nav/index-pc-nav-22.avif){: .card-header-img }
# Survey {: .sr-only }

Takes ~30 seconds. Your answers directly decide which tools, presets, and guides get built next.

<form id="custom-survey">

<p><b>1. How long have you been playing Brown Dust II?</b></p>
<label class="survey-choice-box"><input type="radio" name="experience" value="Brand New (< 1 month)" required>Brand New (&lt; 1 month)</label>
<label class="survey-choice-box"><input type="radio" name="experience" value="Early Game (1–3 months)">Early Game (1–3 months)</label>
<label class="survey-choice-box"><input type="radio" name="experience" value="Midgame (3-12 months)">Midgame (3-12 months)</label>
<label class="survey-choice-box"><input type="radio" name="experience" value="Veteran (1+ year)">Veteran (1+ year)</label>

<hr>

<p><b>2. Where did you first find the Compendium?</b></p>
<label class="survey-choice-box"><input type="radio" name="source" value="Web Search" required>Web Search (Google, etc.)</label>
<label class="survey-choice-box"><input type="radio" name="source" value="Reddit">Reddit</label>
<label class="survey-choice-box"><input type="radio" name="source" value="Discord">Discord</label>
<label class="survey-choice-box"><input type="radio" name="source" value="Miraheze Wiki">Miraheze Wiki</label>
<label class="survey-choice-box"><input type="radio" name="source" value="Souseha's Database">Souseha's Database</label>
<label class="survey-choice-box">
  <div class="survey-choice-other-wrapper">
    <input type="radio" name="source" value="Other" id="other-radio-source">
    <span>Other:</span>
    <input type="text" id="other-text-source" placeholder="Banner site, friend, etc..." disabled>
  </div>
</label>

<hr>

<p><b>3. What did you come here for today?</b> <span class="subtext-label">(Select all that apply)</span></p>
<label class="survey-choice-box"><input type="checkbox" name="purpose" value="New Player / Progression Advice">New Player / Progression Advice</label>
<label class="survey-choice-box"><input type="checkbox" name="purpose" value="Gearing & Crafting">Gearing &amp; Crafting</label>
<label class="survey-choice-box"><input type="checkbox" name="purpose" value="Interactive Tools (Team Evaluator / FH Calc / Shop)">Interactive Tools (Team Evaluator / FH Calc / Shop)</label>
<label class="survey-choice-box"><input type="checkbox" name="purpose" value="Combat Mechanics & Damage Formula">Combat Mechanics &amp; Damage Formula</label>
<label class="survey-choice-box"><input type="checkbox" name="purpose" value="Game Modes / Content Packs / Rapport">Game Modes / Content Packs / Rapport</label>

<hr>

<p><b>4. Overall, how helpful is the Compendium?</b></p>
<span class="subtext-label">(5 — Essential resource, 1 — Not helpful)</span>
<div class="rating-row">
  <label class="rating-cell"><input type="radio" name="overall_rating" value="5" required>5</label>
  <label class="rating-cell"><input type="radio" name="overall_rating" value="4">4</label>
  <label class="rating-cell"><input type="radio" name="overall_rating" value="3">3</label>
  <label class="rating-cell"><input type="radio" name="overall_rating" value="2">2</label>
  <label class="rating-cell"><input type="radio" name="overall_rating" value="1">1</label>
</div>

<hr>

<p><b>5. Did anything slow you down or feel confusing?</b> <span class="subtext-label">(Select all that apply)</span></p>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="Nothing — found what I needed easily">Nothing — found what I needed easily</label>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="Hard to find a page in the sidebar / navigation">Hard to find a page in the sidebar / navigation</label>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="Too much text / needed a quick TL;DR or preset">Too much text / needed a quick TL;DR or preset</label>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="Needed specific character / team recommendations">Needed specific character / team recommendations</label>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="An interactive tool was confusing to use">An interactive tool was confusing to use</label>
<label class="survey-choice-box"><input type="checkbox" name="friction" value="Mobile layout / readability issue">Mobile layout / readability issue</label>

<hr>

<p><b>6. Which upcoming addition would help you the most?</b> <span class="subtext-label">(Pick up to 2)</span></p>
<label class="survey-choice-box"><input type="checkbox" name="wishlist" value="Starter / Budget Team Comps for Fiend Hunt & Content">Starter / Budget Team Comps for Fiend Hunt &amp; Content</label>
<label class="survey-choice-box"><input type="checkbox" name="wishlist" value="Interactive Fated Guest Guide">Interactive Fated Guest Guide</label>
<label class="survey-choice-box"><input type="checkbox" name="wishlist" value="Remaining Game Mode Guides (Mirror Wars, Path, etc.)">Remaining Game Mode Guides (Path of Adventure, Glupy Diner etc.)</label>
<label class="survey-choice-box">
  <div class="survey-choice-other-wrapper">
    <input type="checkbox" name="wishlist" value="Other" id="other-checkbox-wishlist">
    <span>Other:</span>
    <input type="text" id="other-text-wishlist" placeholder="Guild raid planner, JP/KR patch notes..." disabled>
  </div>
</label>

<hr>

<p><b>7. Are you in our Discord server?</b> <span class="subtext-label">(Great place for quick team help, bug reports, and updates)</span></p>
<label class="survey-choice-box"><input type="radio" name="discord_member" value="Yes, already in it">Yes, already in it</label>
<label class="survey-choice-box"><input type="radio" name="discord_member" value="Didn't know there was one">Didn't know there was one</label>
<label class="survey-choice-box"><input type="radio" name="discord_member" value="Not interested / Don't use Discord">Not interested / Don't use Discord</label>

<hr>

<p><b>8. Anything specific you'd like to see, fix, or ask?</b> <span class="subtext-label">(Optional)</span></p>
<textarea name="feedback_long" rows="4" placeholder="Specific pages that felt confusing, bugs, missing topics, or general thoughts..."></textarea>

<hr style="border-top-style: dashed;">

<button type="submit" id="submit-btn">Submit Survey</button>
<div id="status-message"></div>

</form>

<script>
  const form = document.getElementById('custom-survey');
  const btn = document.getElementById('submit-btn');
  const statusMessage = document.getElementById('status-message');
  const scriptURL = 'https://script.google.com/macros/s/AKfycbx8DsS4WqvX63SSJB6S1c0hVZxUIhtDRunLWOwsqXRmmozifC1zluuyb5PUXQ70Y6EB/exec';

// Cap Question 6 ("wishlist") at 2 selections & toggle "Other" inputs
  form.addEventListener('change', (e) => {
    if (e.target.name === 'wishlist') {
      const checked = form.querySelectorAll('input[name="wishlist"]:checked');
      if (checked.length > 2) {
        e.target.checked = false;
      }

      const otherCheckbox = document.getElementById('other-checkbox-wishlist');
      const otherWishlistInput = document.getElementById('other-text-wishlist');
      if (otherCheckbox && otherWishlistInput) {
        const isChecked = otherCheckbox.checked;
        otherWishlistInput.disabled = !isChecked;
        otherWishlistInput.required = isChecked;
        if (isChecked && e.target === otherCheckbox) {
          otherWishlistInput.focus();
        } else if (!isChecked) {
          otherWishlistInput.value = '';
        }
      }
    }

    if (e.target.type === 'radio') {
      const groupName = e.target.name;
      const otherTextInput = document.getElementById(`other-text-${groupName}`);
      if (otherTextInput) {
        if (e.target.value === 'Other') {
          otherTextInput.disabled = false;
          otherTextInput.required = true;
          otherTextInput.focus();
        } else {
          otherTextInput.disabled = true;
          otherTextInput.required = false;
          otherTextInput.value = '';
        }
      }
    }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    btn.disabled = true;
    btn.textContent = "Submitting...";

    const formData = new FormData(form);

    // Handle radio "Other" fields
    const allOtherInputs = form.querySelectorAll('input[id^="other-text-"]:not(#other-text-wishlist)');
    allOtherInputs.forEach(input => {
      const groupName = input.id.replace('other-text-', '');
      if (formData.get(groupName) === 'Other') {
        formData.set(groupName, input.value.trim());
      }
      input.disabled = true;
    });

    // Handle checkbox "Other" in wishlist, then join multi-select fields
    const wishlistOtherInput = document.getElementById('other-text-wishlist');
    const wishlistValues = formData.getAll('wishlist').map(val => {
      if (val === 'Other' && wishlistOtherInput) {
        const custom = wishlistOtherInput.value.trim();
        return custom ? `Other: ${custom}` : 'Other';
      }
      return val;
    });
    formData.delete('wishlist');
    formData.set('wishlist', wishlistValues.join(', '));
    if (wishlistOtherInput) wishlistOtherInput.disabled = true;

    ['purpose', 'friction'].forEach(field => {
      const values = formData.getAll(field);
      formData.delete(field);
      formData.set(field, values.join(', '));
    });

    const allOtherInputs = form.querySelectorAll('input[id^="other-text-"]');
    allOtherInputs.forEach(input => {
      const groupName = input.id.replace('other-text-', '');
      if (formData.get(groupName) === 'Other') {
        formData.set(groupName, input.value);
      }
      input.disabled = true;
    });

    fetch(scriptURL, { method: 'POST', body: formData })
      .then(() => {
        statusMessage.className = 'status-success';
        statusMessage.style.color = "#4ade80";
        statusMessage.innerHTML = `
          Survey submitted successfully! Thank you for the feedback.<br>
          <span style="color: var(--md-default-fg-color--light); font-size: 0.9em;">
            Want to ask questions, discuss builds, or share more feedback? 
            <a href="https://discord.gg/tays83ew3N" target="_blank" rel="noopener">Join our Discord server →</a>
          </span>
        `;
        form.reset();
      })
      .catch(error => {
        console.error('Error!', error.message);
        statusMessage.className = 'status-error';
        statusMessage.style.color = "#f87171";
        statusMessage.textContent = "There was an error submitting the survey.";
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = "Submit Survey";
      });
  });
</script>