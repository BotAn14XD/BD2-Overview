---
comments: true
image: assets/images/site-assets/banners/fh-banner.png
hero: assets/images/site-assets/index-pc-nav/index-pc-nav-19.avif
icon: fontawesome/solid/spaghetti-monster-flying

---

![Fiend Hunter](../assets/images/site-assets/index-pc-nav/index-pc-nav-19.avif){: .card-header-img fetchpriority=high loading=eager }
# Fiend Hunter {: .sr-only }

Fiend Hunter is an activity revolving around defeating a Boss that becomes stronger with each level. Defeating the Boss successfully grants various rewards.

To access the game mode, press the [Season Event](events.md) logo, then click the corresponding button.

??? image "Image Guide"
    ![Image Guide](../assets/images/fiend-hunter/fh-access-menu.avif)

---

!!! image "Fiend Hunter Menu"
    ![Fiend Hunter Menu](../assets/images/fiend-hunter/fh-new.avif)

---
## Fiend Hunter Schedule

Fiend Hunter is Seasonal, biweekly content. Each Fiend Hunter season is separated into 2 phases, each lasting 1 week:
    
* **Preparation Period**, during which you can do **Practice battles** and **cannot** obtain Rewards.
* **Hunting Period**, during which you attack the Boss directly and gain Rewards based on your performance.

??? image "Event Schedule"
    ![Event Schedule](../assets/images/season-event/schedule.avif)

The Fiend Hunter schedule completely aligns with [Season Events](events.md); or, to be more precise, Fiend Hunter is a part of Season Events.
{{ redirect_btn('content/events/', 'More about Season Events', '#e5b567') }}

On the last day of the Hunting Period, a Settlement Period starts at {{ time('15:00') }}, after which you can no longer challenge the Boss.

---

## Boss

Each Season you fight a different Boss. Each Boss occupies specific tiles of a 3x4 battlefield grid, similar to Regular Battles.
??? image "Example of the tiles that are occupied by the Boss"
    ![Fiend Hunter Occupied Tiles](../assets/images/fiend-hunter/FH_tiles.avif)
{{ redirect_btn('mechanics/battle/#grid-system', 'More about Grid System', '#e5b567') }}

You can also check the tiles by inspecting the Boss info in the Fiend Hunter Menu.

??? image "Image Guide" 
    ![Image Guide](../assets/images/fiend-hunter/FH_tiles_2.avif)

### Boss Stages

Fiend Hunter Bosses have 5 different stages you can freely choose between in both **Normal** and **Practice** Battles.

These stages are called **Easy**, **Normal**, **Hard**, **Very Hard** and **Challenge** difficulties.

**Challenge** difficulty is meant as a pure damage contest for players to compete in, while the rest of the difficulties provide rewards upon clear.

<!--Fiend Hunter Bosses have 25 initial Levels you can freely choose between in both **Normal** and **Practice** Battles. However, after defeating Level 25, you will face Level 26 — meaning the Boss, in theory, has infinitely many Difficulty Levels.-->

Each new Level is progressively harder thanks to scaling parameters such as  {{ HP }} [**HP**{.white}](../misc/slang.md?term=Health) and {{ATK}} [**ATK**{.yellow}](../misc/slang.md?term=Attack) / {{MATK}} [**MATK**{.magenta}](../misc/slang.md?term=Magical Attack).

### Boss Stats

<!--!!! warning "REVAMP IN PROGRESS"
    ![Elise](../assets/images/site-assets/illust_face6080250_315_5.avif){.icon-portrait-callout}
    **This section needs a rewrite due to the update and will be revamped soon. Thank you for your patience!**-->

Each Boss stat consists of 2 addends. They scale the same way, but use different values.

Each addend has its own predetermined **Base Value**, **Linear Growth** and **Scale Growth** parameters for {{ HP }} **HP** and {{ATK}} **ATK**{.yellow} or {{MATK}} **MATK**{.magenta}.

Addends scale from an arbitrary parameter, which is represented by either a Stage number (1 — 5) or a specific Level value (from the legacy Fiend Hunter system).

**Linear Growth** is responsible for scaling immediately, while **Scale Growth** has a much greater impact at higher difficulties.

!!! example "Stat Formula"

    $\text{Value} = \displaystyle\sum_{i=1}^{2}{\text{round}\left[\text{Base}_i \cdot 1.1 \cdot \left(1 + (\text{Parameter}_{i} -1) \cdot \text{Rate}_i \cdot 0.01 \cdot \text{Parameter}_{i}^{\text{Slope}_{i}} \right)\right]}$

    * $\text{Base} \rightarrow \text{Base Value}$
    * $\text{Parameter}_1 \rightarrow \text{Number of the stage, 1 — 5}$
    * $\text{Parameter}_2 \rightarrow \text{Arbitrary parameter, previously the Boss Level}$
    * $\text{Rate} \rightarrow \text{Linear Growth Parameter}$
    * $\text{Slope} \rightarrow \text{Scale Growth Parameter}$

    ??? abstract "Legacy Stat Formula"
        $\text{Value} = \text{round}\left[\text{Base} \cdot 1.1 \cdot \left(1 + (\text{Level}-1) \cdot \text{Rate} \cdot 0.01 \cdot \text{Level}^\text{Slope} \cdot \text{Stage Ratio}\right)\right]$

        * $\text{Base} \rightarrow \text{Base Value}$
        * $\text{Level} \rightarrow \text{Boss Level}$
        * $\text{Rate} \rightarrow \text{Initial Growth Parameter}$
        * $\text{Slope} \rightarrow \text{Scale Growth Parameter}$
        * $\text{Stage Ratio} \rightarrow \text{Level Related Multiplier}$

        * Boss had specific **levels**, after which a new **Stage** is applied. That *could* modify the final stat value, although for quite some time it had no impact. 

??? example "Formula Explanations & Limitations"
    * **Rounding** in the formula works as follows:
        * For {{HP}} **HP**, **rounding down to 3 significant figures** is applied. 
        * For {{ATK}} **ATK**{.yellow} and {{MATK}} **MATK**{.magenta}, **rounding to the nearest integer** is applied instead, with 0.5 being rounded **down**.
    * Parameters **do not change** with difficulty.
    * **Challenge** replaces the second addend with fixed values (about **+9T** {{HP}} **HP** and **+5000** {{ATK}} **ATK**{.yellow} / {{MATK}} **MATK**{.magenta}).
    * {{ATK}} **ATK**{.yellow} / {{MATK}} **MATK**{.magenta} in Easy Difficulty does not include the second addend.

{{ redirect_btn('misc/fh-calc/', 'Stats Data', '#e5b567') }}
{{ redirect_btn('https://github.com/BotAn14XD/BD2-Overview/blob/main/docs/assets/data/fiend-hunter-bosses.json', 'Parameters Data', '#e5b567') }}


### Boss Skills

All Bosses have two types of skills: **Basic** and **Conditional** Skills. Each Skill is "tied" to a specific body part of the Fiend Hunter Boss. You can check these Skills by inspecting the Boss in the Fiend Hunter Menu, just like the grid tiles.
??? image "Image Guide"
    ![Skills Boss Information](../assets/images/fiend-hunter/fh_skills.avif)

* **Basic Skills** are the ones that the Boss will definitely use during the fight.
    * The final Basic Skill always causes **Instant Death**, preventing you from playing for an extended turn period.
* **Conditional Skills** are actions the Boss will use only if a particular condition is met.
    * Conditional Skills can only be triggered a **fixed number of times per battle** or a **fixed number of times per team**.
    * This type of Skill will be used instead of the next scheduled Basic Skill as soon as its condition is met, delaying the latter.

It is essential to understand the Skills to maximize your damage.

### Poise

The **Poise** is a mechanic that allows you to increase damage by meeting a specific condition.

Whenever you trigger the condition, Poise is reduced by 1. Upon Poise reaching 0, the Fiend enters the **Guard Down** state and takes increased damage.

To check current Poise status, refer to the Poise Icon below the Boss icon.

??? image "Image Guide"
    ![Poise in Battle](../assets/images/fiend-hunter/poise.avif)

Neither breaking the Poise nor entering the Guard Down state changes Turn / Skill mechanics.

**Guard Down** carries between teams and Poise is not regenerated between teams as well.

??? image "Guard Down Cutscene"
    [![](../assets/images/fiend-hunter/guard_down_2.avif){ .nsfw-click-reveal }](../assets/images/fiend-hunter/guard_down_2.avif){ .glightbox data-gallery="nsfw" }

### Weak Points

**Weak Points** are specific body parts that may or may not be present.

Each Weak Point takes additional damage and is displayed as text reading **WEAK** along with a Damage Increase multiplier.

??? image "Weak Points Display"
    ![Weak Points Display](../assets/images/fiend-hunter/weak-points.avif)

---

## Battle

For the Battle, you can deploy up to **3** teams with **5** Companions in each. Each team goes strictly in the set order (Team 1 &rarr; Team 2 &rarr; Team 3).

You are also free to choose any difficulty stage you want to face, including Challenge one.

Once the Battle starts and Team 1 perishes, Team 2 replaces it; this continues until every team has perished.

!!! image "Fiend Hunter Battle" 
    ![Fiend Hunter Battle Image](../assets/images/fiend-hunter/FH_battle.avif)

As mentioned earlier, the Boss has a set Skill pattern, which is displayed on the right side of the screen. You can also see the next Skill having the **NEXT** label. Skills are used from top to bottom, except for Conditional Skills.
??? image "Boss Skill Order"
    ![Boss Skill Order](../assets/images/fiend-hunter/fh-skillset.avif)

!!! abstract "Combat Behavior"
    * Boss Tiles cannot be knocked back or silenced. 
    * Whenever a team dies from any source **other than the Boss's final Basic Skill**, the Boss Skill cycle **continues**, meaning the **Boss will not reset their Skills**.
        * This implies that teams should aim to survive until that final Basic Skill.
    * Characters **cannot evade** Boss hits. The only way to not get hit is to position your Companions correctly.

### Team Switch

You can quickly switch teams in Fiend Hunter. Switching only goes forward from Team 1 to Team 2 to Team 3, with no option to bring a previous team back.

Switching acts as an external Instant Death mechanic; therefore, it **does not refresh** the Boss's Skills.

This feature is overall rarely used, with the sole exception of saving time at high levels when you do not wish to climb higher but still want to claim your daily rewards.

??? image "Team Switch Warning Menu"
    ![Team Switch Warning Menu](../assets/images/fiend-hunter/switch_team.avif)

---

## Damage Mechanic

Since you can challenge any Difficulty Stage, it is possible that you won't deal enough damage to clear it entirely.

If this happens, you will automatically defeat all stages whose HP thresholds are lower than the damage you dealt. Your full damage score will then carry over and be applied to the next stage.

!!! example "Example"
    Assume the Boss named Dark Magica has 573M {{HP}} **HP** at Hard Difficulty, and 6.91B {{HP}} **HP** at Very Hard Difficulty.

    If you challenge Very Hard but only manage to deal a total of **1B** **damage**:
    
    * You will clear **Easy, Normal and Hard difficulties** (since 1B is greater than 573M).
    * Your **Very Hard** Boss will take damage equal to the same 1B {{HP}} **HP**.

You can attack the boss as much as you want, but **only the best result** will be saved. 

<!--You can continue dealing damage to the Boss the **following day**, either by attacking manually or by using the **Quick Battle** feature.

!!! abstract "Quick Battle" 
    **Quick Battle** allows you to instantly apply your most serious recorded damage from the previous day. However, the system only saves this damage record for the **highest level your damage actually reached**, not the level you originally clicked on.

    Using the example from above, even though you challenged Level 15 on Day 1, your damage only reached Level 11. Therefore, on Day 2, you will have Quick Battle unlocked **only for Level** 11.
    
    Once you use Quick Battle, you will deal that same 500M damage and **defeat** Level 11. 

    However, **you will no longer be able to Quick Battle** **Level 12** because your damage history never successfully reached it on Day 1, meaning you must challenge it manually.

    ??? image "Quick Battle Button Location"
        ![Quick Battle Button Location](../assets/images/fiend-hunter/quick_battle.avif)

    You can check how much daily damage you need to clear a specific Level using **Souseha's Database** or the **Author's Fiend Hunter Sheets**.

    ??? image "An Example of Fiend Hunter Damage Threshold Chart"
        ![Fiend Hunter Damage Threshold Chart](../assets/images/fiend-hunter/threshold.avif)

    {{ redirect_btn('https://browndust2-db.souseha.com/en/fiend-season-calculator', "Souseha's Database Threshold Chart", '#e5b567') }}
    {{ redirect_btn('https://docs.google.com/spreadsheets/d/1c8SuOk7aAy2ZWZ13SjM-spg9YJ9zcN4g1lTWmpaQhYI/edit?gid=1944196942#gid=1944196942', "BotAn's Fiend Hunter Threshold Data", '#e5b567') }}

-->
## Replicate Battle

If you accidentally cleared the Stage but do not want to repeat everything manually for the next one or if you just want to change something in your clear, but don't want to run multiple team skillset once again, you can **Save Battle Data** and use **Replicate Battle Feature**.

??? image "Image Guide"
    ![Replicate Battle Guide](../assets/images/fiend-hunter/replicate-battle.avif)

**Replicate Battle** will enable Auto-Play, copying your **skills**, **bursts** and **positioning** on **each Turn**.

You can cancel replicating at any moment. Once the Turn count exceeds saved data, Auto Play stops automatically.

### Code System

If you want to share your team and rotation or use someone else's, you have the ability to use the **code**.

To generate the code, press the **Replicate Battle** and then **Create Code**.

??? image "Image Guide"
    ![Creating Code](../assets/images/fiend-hunter/code-create.avif)

You can create the code only from the latest saved battle data, although you can keep up to 10 **codes**.

Codes are viable only for a given season and are reset at the end of the season.

To use the code, enter it in the box below.

??? image "Image Guide"
    ![Using Code](../assets/images/fiend-hunter/code-use.avif)

Note that the code **ignores Gear**, therefore you must equip units yourself.

**Code cannot be used if you miss any Costume from used ones.** Additionally, Replicate Battle will stop if any unit dies, you lack SP compared to the recorded run, or your units cooldowns mismatch the recorded ones in the run.

---

## Rewards

In Fiend Hunter, you obtain rewards based on **Stage Clear** and **Rankings**.

* **Clear Rewards** contain {{Draw_Ticket}} **Draw Tickets**, {{Tear_of_Goddess}} **Tears of Goddess**, {{Refining_Powder}} **Refining Powder**, {{Gold}} **Gold** and **Event Currency**.
* **Rankings Rewards** contain {{Draw_Ticket}} **Draw Tickets**, {{Refining_Crystal}} **Refining Crystals**.


!!! abstract "Clear Rewards"
    * **Easy Difficulty**: 10 {{Draw_Ticket}} **Draw Tickets** & 5K **Event Currency**
    * **Normal Difficulty**: 10 {{Draw_Ticket}} **Draw Tickets** & 15K **Event Currency**
    * **Hard Difficulty**: 10 {{Draw_Ticket}} **Draw Tickets** & 1 {{Tear_of_Goddess}} **Tear of Goddess** & 30K **Event Currency**
    * **Very Hard Difficulty**: 225K {{Refining_Powder}} **Refining Powder** & 1.5M {{Gold}} **Gold** & 50K **Event Currency**

    ---

    **Total**: 30 {{Draw_Ticket}} **Draw Tickets**, 225K {{Refining_Powder}} **Refining Powder**, 1 {{Tear_of_Goddess}} **Tear of Goddess**, 1.5M {{Gold}} **Gold**
---

## Ranking

Since Fiend Hunter is a competitive [PvE](../misc/slang.md/?term=PvE) game mode, it features a ranking system.

Rankings are determined by the **highest damage dealt** for the highest achieved difficulty (notably Challenge), and rewards are distributed once the season is over.

!!! abstract "Ranking Rewards"
    * Rank 1: 5 {{Draw_Ticket}} **Draw Tickets** & 300 {{Refining_Crystal}} **Refining Crystals** & **"Victory! Marianne 4"** sticker & **Boss Gold Trophy**
    * Rank 2 - 10: 5 {{Draw_Ticket}} **Draw Tickets** & 300 {{Refining_Crystal}} **Refining Crystals** & **"Victory! Marianne 3"** sticker & **Boss Silver Trophy**
    * Rank 11 - 100: 5 {{Draw_Ticket}} **Draw Tickets** & 300 {{Refining_Crystal}} **Refining Crystals** & **"Victory! Marianne 2"** sticker & **Boss Bronze Trophy**
    * Rank 101 - 1000: 4 {{Draw_Ticket}} **Draw Tickets** & 300 {{Refining_Crystal}} **Refining Crystals** & **"Victory! Marianne 1"** sticker & **Boss Tarnished Bronze Trophy**
    * Rank 101 - Top 5%: 3 {{Draw_Ticket}} **Draw Tickets** & 250 {{Refining_Crystal}} **Refining Crystals** & **"Victory! Marianne 1"** sticker
    * Top 5.1% - 10%: 3 {{Draw_Ticket}} **Draw Tickets** & 200 {{Refining_Crystal}} **Refining Crystals**
    * Top 10.1% - 30%: 3 {{Draw_Ticket}} **Draw Tickets** & 150 {{Refining_Crystal}} **Refining Crystals**
    * Top 30.1% - 50%: 3 {{Draw_Ticket}} **Draw Tickets** & 100 {{Refining_Crystal}} **Refining Crystals**
    * Top 50.1% - 100%: 3 {{Draw_Ticket}} **Draw Tickets** & 50 {{Refining_Crystal}} **Refining Crystals**

---

## Return and Break Seasons

### Break Season

Whenever a bug is found that heavily impacts rankings, a **Break Season** is introduced in place of a normal one.

During a Break Season, you will receive the rewards for Rank 1 (except the sticker and trophy) regardless of your personal ranking as long as you participated in Fiend Hunter at all.

You can spot a Break Season by checking in-game notifications or noticing the "Break Season" label within the Fiend Hunter menu itself.

!!! image "Break Season"
    ![Break Season](../assets/images/fiend-hunter/break_season.avif)

After some time, a **Return Season** will be introduced, featuring the same Boss.

!!! tip "...Even if this is a Break Season..."
    you still should try your best.

    * You still get all resources from **Clear Rewards**.
    * You also gain **Event Currency** that will **not** be obtainable during the **Return Season**, so you will want to clear out the [Event Shop](events.md/#event-shop).

### Return Season

The **Return Season** is a rerun of the **Break Season** after the bug fix.

There is no fixed amount of time between the Break and Return Seasons. It also runs independently of the regular Fiend Hunter cycle. That means you should check **Maintenance / Developer Notes** for their schedule (if any).

Similar to the Break Season, the Return Season also has a label in the menu. Additionally, you can access the rerun season via the **Home Screen**.

!!! image "Return Season & Access Guide"
    ![Return Season](../assets/images/fiend-hunter/return-season.avif)
    ![Return Season Access Button](../assets/images/fiend-hunter/return_season_2.avif)

Since this is a rerun, **no Preparation Period is given**; instead, it starts directly from the **Hunting Period** and lasts **for the entire duration of the current Fiend Hunter Boss's Preparation Period**.

This ensures you do not have two Boss fights daily, but essentially forces you to attack different Bosses for three weeks straight *(Hunting Period of the Boss №1 &rarr; Preparation Period of the Boss №2 & Hunting Period for the Return Season &rarr; Hunting Period of the Boss №2)*.

#### Ban System

Since a Return Season happens later in the timeline, new costumes released in the interim could change the meta for that specific Boss.

To ensure fair play, a **Ban System** is introduced for Return Seasons.

??? image "Banned Costumes List During Return Season"
    ![Banned Costumes List](../assets/images/fiend-hunter/ban_system.avif)

This system forbids using Companions (or individual Costumes) for the Boss. 

If all of a Companion's costumes are banned, they cannot be deployed for battle. Otherwise, if only one of their many Costumes is banned, you are allowed to deploy the Companion, but using the banned Costume will be prohibited.

??? image "Ban System in Action"
    ![Ban System in Action](../assets/images/fiend-hunter/ban_system_1.avif)

!!! tip "...Even if this is a Return Season..."
    ...you still should try your best.

    * You still get all resources from **Clear Rewards**, **even if you claimed them during the Break Season**.

---

## Fiend Hunter Guide

Since figuring out the best strategy for Fiend Hunter can be tricky for the average player, you have a few options:

* **Option 1: Follow YouTube Guides**{.yellow}

    <!--* **Pod** for more newbie-friendly clears;-->
    * **Shimonami しもなみ** for advanced clears.
    
    <!--{{ redirect_btn('https://www.youtube.com/@pod2005', "Pod's YouTube Channel", '#e5b567') }}-->
    {{ redirect_btn('https://www.youtube.com/@Shimonami', "Shimonami's YouTube Channel", '#e5b567') }}

* **Option 2: Follow Souseha's Database Templates**{.yellow}

    It acts as a sort of forum where players can share their clears for the specific Boss.
    {{ redirect_btn('https://browndust2-db.souseha.com/en/formation/list', "Souseha's Database", '#e5b567') }}

* **Option 3: Follow the Arca Live Forum**{.yellow}

    This option is similar to the second; however, it is a **Korean forum**. Therefore, you should use a translator, but generally speaking, images do not need any translation.
    {{ redirect_btn('https://arca.live/b/browndust2/', "Arca Live Forum", '#e5b567') }}

---

## Related Links

* [Brown Dust II Fiend Hunter Data by <u>BotAn</u>](https://docs.google.com/spreadsheets/d/1c8SuOk7aAy2ZWZ13SjM-spg9YJ9zcN4g1lTWmpaQhYI/edit?gid=769427679#gid=769427679)
* [Fiend Season Calculator | Brown Dust II Database by <u>Souseha</u>](https://browndust2-db.souseha.com/en/fiend-season-calculator)
<!--* [<u>Pod</u> | YouTube](https://www.youtube.com/@pod2005)-->
* [<u>Shimonami しもなみ</u> | YouTube](https://www.youtube.com/@Shimonami)
* [Formation Templates | Brown Dust II Database by <u>Souseha</u>](https://browndust2-db.souseha.com/en/formation/list)
* [Arca Live Forum](https://arca.live/b/browndust2/)